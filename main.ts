import { cpSync, lstatSync, mkdirSync, openSync, readSync, closeSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';

const source = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const caps = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

mkdirSync(output, { recursive: true });
for (const folder of ['game', 'screenshots']) {
  cpSync(join(source, folder), join(output, folder), { recursive: true, verbatimSymlinks: true });
}

try {
  writeFileSync(join(output, 'dossier.json'), buildDossier(output, caps));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error('main.ts: no dossier.json written');
  try {
    for (const issue of refusalDetails()) console.error('  ' + issue);
  } catch (scanError) {
    console.error('  Could not finish inspecting the output:', scanError);
  }
  console.error('buildDossier:', error.message);
  process.exitCode = 1;
}

function refusalDetails() {
  const issues: string[] = [];
  let entries = 0;
  let bytes = 0;
  function inspect(relative: string) {
    const path = join(output, 'game', relative);
    const stats = lstatSync(path);
    if (relative) entries++;
    if (Buffer.byteLength(relative) > caps.game_path_max_bytes) {
      issues.push(`dossier cap: game/${relative} exceeds ${caps.game_path_max_bytes} path bytes`);
    }
    if (stats.isDirectory()) {
      for (const name of readdirSync(path)) inspect(join(relative, name));
    } else if (stats.isFile()) {
      bytes += stats.size;
    } else {
      issues.push(`dossier: game/${relative} must be a plain file or directory`);
    }
  }
  inspect('');
  if (entries > caps.game_max_files) issues.push(`dossier cap: game/ has ${entries} entries (max ${caps.game_max_files})`);
  if (bytes > caps.game_max_bytes) issues.push(`dossier cap: game/ has ${bytes} bytes (max ${caps.game_max_bytes})`);

  const index = lstatSync(join(output, 'game/index.html'), { throwIfNoEntry: false });
  if (!index?.isFile()) issues.push('dossier: game/index.html must be a regular file');
  else if (index.size > INDEX_HTML_MAX_BYTES) issues.push(`dossier: game/index.html has ${index.size} bytes (max ${INDEX_HTML_MAX_BYTES})`);

  const folder = join(output, 'screenshots');
  const shots = readdirSync(folder, { withFileTypes: true }).filter(entry => entry.isFile() && !entry.name.startsWith('.'));
  if (!shots.length) issues.push('dossier: screenshots/ contains no images');
  if (shots.length > caps.screenshots.max) issues.push(`dossier cap: screenshots/ has ${shots.length} files (max ${caps.screenshots.max})`);
  for (const { name } of shots) {
    const path = join(folder, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) issues.push(`dossier: invalid screenshot name ${name}`);
    const size = lstatSync(path).size;
    if (size > caps.screenshots.max_bytes) issues.push(`dossier cap: screenshots/${name} has ${size} bytes (max ${caps.screenshots.max_bytes})`);
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, head.length, 0);
    } finally {
      closeSync(fd);
    }
    if (head.toString('hex') !== '89504e470d0a1a0a' && head.subarray(0, 3).toString('hex') !== 'ffd8ff') {
      issues.push(`dossier: screenshots/${name} must be PNG or JPEG`);
    }
  }
  return issues;
}
