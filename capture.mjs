// Capture the four WORD DELI screenshots in real Chromium (CDP pipe),
// serving game/ files through Fetch interception — no server, no network.
// Usage: CHROME_BIN=<chromium> node capture.mjs [outdir] [--cover2]
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const args = process.argv.slice(2);
const coverOnly = args.includes('--cover2');
const manifest = coverOnly
  ? [{ name: '1-cover2.jpg', query: '?shot=cover2&seed=190' }]
  : JSON.parse(await readFile(new URL('./shots.json', import.meta.url), 'utf8'));
const output = args.find(arg => arg !== '--cover2') ?? 'screenshots';
const origin = 'http://127.0.0.1:8080';
const markers = { cover: 'THE RECIPE', cover2: 'READY TO SERVE', howto: 'HOW TO PLAY', rush: 'SPECIAL', end: 'SHIFT COMPLETE' };
const profile = await mkdtemp(join(tmpdir(), 'deli-chrome-'));
const browser = spawn(process.env.CHROME_BIN ?? 'chromium', [
  '--headless', '--no-sandbox', '--disable-gpu', '--disable-background-networking',
  '--no-first-run', '--remote-debugging-pipe', `--user-data-dir=${profile}`, 'about:blank'
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const closed = new Promise(resolve => browser.once('close', resolve));
const pending = new Map();
let sequence = 0;
let sessionId;
let buffer = '';
const errors = [];

function send(method, params = {}, session) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Chrome timed out on ${method}`));
    }, 15000);
    pending.set(id, { resolve, reject, timer });
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId: session }) + '\0');
  });
}

function terminate(error) {
  for (const { reject, timer } of pending.values()) {
    clearTimeout(timer);
    reject(error);
  }
  pending.clear();
}
browser.on('error', terminate);
browser.on('exit', () => terminate(new Error('Chrome exited')));
for (const pipe of browser.stdio.slice(3)) pipe.on('error', terminate);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

async function handle(message) {
  if (message.id) {
    const call = pending.get(message.id);
    if (!call) return;
    pending.delete(message.id);
    clearTimeout(call.timer);
    if (message.error) call.reject(new Error(message.error.message));
    else call.resolve(message.result);
  } else if (message.method === 'Runtime.exceptionThrown') {
    errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
  } else if (message.method === 'Fetch.requestPaused') {
    const { requestId, request } = message.params;
    const url = new URL(request.url);
    const path = url.pathname;
    if (url.origin !== origin || !/^\/(index\.html|style\.css|src\/[a-z]+\.js)$/.test(path)) {
      errors.push(`Unexpected request ${request.url}`);
      await send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }, sessionId);
      return;
    }
    const bytes = await readFile(new URL('./game' + path, import.meta.url));
    await send('Fetch.fulfillRequest', {
      requestId, responseCode: 200, body: bytes.toString('base64'),
      responseHeaders: [{ name: 'Content-Type', value: types[extname(path)] ?? 'text/plain' }]
    }, sessionId);
  }
}

browser.stdio[4].setEncoding('utf8').on('data', chunk => {
  buffer += chunk;
  const packets = buffer.split('\0');
  buffer = packets.pop();
  for (const packet of packets) handle(JSON.parse(packet)).catch(error => errors.push(error.message));
});

async function ready(marker) {
  const expression = `document.readyState === 'complete' && document.body && document.body.innerText.includes(${JSON.stringify(marker)})`;
  for (let attempt = 0; attempt < 300; attempt++) {
    if (errors.length) throw new Error(errors.join('\n'));
    const { result } = await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
    if (result.value) {
      await new Promise(resolve => setTimeout(resolve, 400));
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw new Error(`Game did not render marker: ${marker}`);
}

try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
  for (const domain of ['Page', 'Runtime', 'Fetch']) await send(`${domain}.enable`, {}, sessionId);
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
  await mkdir(output, { recursive: true });
  for (const { name, query } of manifest) {
    const shot = new URLSearchParams(query).get('shot');
    await send('Page.navigate', { url: origin + '/index.html' + query }, sessionId);
    await ready(markers[shot] ?? '');
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 }, sessionId);
    const bytes = Buffer.from(data, 'base64');
    if (bytes.length > 262144) throw new Error(`${name} exceeds 256 KiB (${bytes.length})`);
    await writeFile(join(output, name), bytes, { flag: coverOnly ? 'wx' : 'w' });
    console.log(`${name} ${bytes.length} bytes`);
  }
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  if (browser.pid && browser.exitCode === null && browser.signalCode === null) browser.kill();
  await closed;
  await rm(profile, { recursive: true, force: true });
}
