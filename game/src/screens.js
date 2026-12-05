import { PANTRY_SIZE, inPantry } from './wordlist.js';
import { RECIPE_COUNT, ruleLabel, satisfies, verifiedOrder } from './recipes.js';
import { mulberry32, shuffle } from './random.js';
import { streakMultiplier } from './scoring.js';
import {
  builtWord, canServe, debrief, patienceRatio, SEND_BACK_COST, SHIFT_LENGTH,
  startShift, serve, tick, typeLetter,
} from './game.js';

const number = value => value.toLocaleString('en-US');
const orderNumber = value => String(value).padStart(2, '0');
const flame = '<span class="flame" aria-hidden="true"></span>';

function header(right = '<span class="house-note">THE WORD COUNTER</span>') {
  return `<header class="masthead">
    <div class="brand"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>WORD DELI</div>
    <div class="header-right">${right}</div>
  </header>`;
}

export function howToScreen() {
  return `${header()}
    <main class="intro">
      <article class="paper guide">
        <div class="ticket-kicker">COUNTER GUIDE</div>
        <h1>HOW TO PLAY</h1>
        <p class="twist">EVERY ORDER IS A RECIPE.<br>COOK ANY WORD THAT FITS IT.</p>
        <ol class="instructions">
          <li>Read the order ticket.</li>
          <li>Build a pantry word from the rack.</li>
          <li>Match every rule and serve.</li>
          <li>Beat the timer. Three burns end it.</li>
        </ol>
        <p class="guide-controls">CLICK TILES OR TYPE <span>·</span> ENTER = SERVE <span>·</span> BACKSPACE = UNDO</p>
      </article>
      <aside class="intro-side" aria-label="What’s on the menu">
        <div class="menu-counts">
          <p><strong>${number(PANTRY_SIZE)}</strong> PANTRY WORDS</p>
          <p><strong>${RECIPE_COUNT}</strong> RECIPE TEMPLATES</p>
          <p><strong>${SHIFT_LENGTH}</strong> ORDERS PER SHIFT</p>
        </div>
        <button type="button" class="button light start-button" data-action="start">START SHIFT</button>
      </aside>
    </main>`;
}

function feedback(shift, word) {
  return shift.order.rules.map(rule => {
    const state = word ? (satisfies(word, rule) ? 'pass' : 'fail') : 'waiting';
    const symbol = { pass: '✓', fail: '✗', waiting: '' }[state];
    const spoken = { pass: 'met', fail: 'unmet', waiting: 'waiting' }[state];
    return `<li class="${state}"><span class="checkbox" aria-hidden="true">${symbol}</span>
      ${ruleLabel(rule)}<span class="sr-only">, ${spoken}</span></li>`;
  }).join('');
}

function rackTile(letter, index, used) {
  return `<button type="button" class="tile ${used ? 'used' : ''}" data-action="place"
    data-value="${index}" aria-label="Add ${letter}" ${used ? 'disabled' : ''}>${letter}</button>`;
}

function wordTiles(shift) {
  const forbidden = new Set(shift.order.rules.filter(rule => rule.kind === 'no').map(rule => rule.value));
  return Array.from({ length: shift.order.rack.length }, (_, slot) => {
    const index = shift.placed[slot];
    if (index === undefined) return '<span class="slot" aria-hidden="true"></span>';
    const letter = shift.order.rack[index];
    return `<button type="button" class="tile${forbidden.has(letter) ? ' forbidden' : ''}" data-action="return" data-value="${index}"
      aria-label="Return ${letter}">${letter}</button>`;
  }).join('');
}

function flashText(flash) {
  if (!flash) return '';
  if (flash.kind === 'burn') return '<strong>BURNT!</strong> NEXT ORDER UP';
  if (flash.kind === 'skip') return `<strong>−${SEND_BACK_COST}</strong> ORDER SENT BACK`;
  const { points, letters, rules, tip, multiplier, word } = flash.result;
  return `<strong>+${points} · ${word}</strong> (${letters} LETTERS × ${rules} RULES + ${tip} TIP) × ${multiplier}`;
}

function burntRail(shift) {
  const tickets = shift.burns.map(burn => `
    <div class="burnt-slip"><span>ORDER ${orderNumber(burn.number)}</span><strong>BURNT!</strong></div>
  `).join('');
  return `<aside class="burnt-rail" aria-label="Burnt orders">
    <div class="rail-title">BURNT RAIL <span>${shift.burns.length}/3</span></div>${tickets}
  </aside>`;
}

export function counterScreen(shift, callout = '', hero = false) {
  const word = builtWord(shift);
  const ready = canServe(shift);
  const status = ready ? 'READY TO SERVE' : word && !inPantry(word) ? 'NO PANTRY MATCH YET' : 'BUILD A WORD';
  const fourRules = shift.order.rules.length === 4;
  const multiplier = streakMultiplier(shift.streak);
  const stats = `<span class="coins">${number(shift.coins)} COINS</span>
    <span class="streak ${shift.streak > 1 ? 'hot' : ''}">${flame} ×${multiplier} <span>STREAK</span></span>`;

  return `${header(stats)}
    <main class="counter${hero ? ' cover-hero' : ''}">
      <div class="order-side">
        <article class="paper order">
          <div class="ticket-kicker">ORDER ${orderNumber(shift.index + 1)} <span>/ ${SHIFT_LENGTH}</span></div>
          <h1 tabindex="-1">${fourRules ? 'CHEF’S SPECIAL' : 'THE RECIPE'}</h1>
          <ul class="rules">${feedback(shift, word)}</ul>
          <div class="patience">
            <div class="patience-label">PATIENCE <span id="seconds">${Math.ceil(shift.remaining / 1000)} SEC</span></div>
            <progress id="patience" aria-label="Customer patience" max="1" value="${patienceRatio(shift)}"></progress>
          </div>
        </article>
        ${burntRail(shift)}
      </div>
      <section class="workbench" aria-label="Word counter">
        <div class="build-head"><h2>ON THE COUNTER</h2><span>${status}</span></div>
        <div class="tile-row build-row" aria-label="Placed tiles">${wordTiles(shift)}</div>
        <div class="notices" aria-live="polite">${callout
          ? `<div class="callout">${callout}</div>`
          : flashText(shift.flash)}</div>
        <div class="rack">
          <h2>LETTER RACK</h2>
          <div class="tile-row" aria-label="Rack tiles">${shift.order.rack.map((letter, index) =>
            rackTile(letter, index, shift.placed.includes(index))).join('')}</div>
        </div>
        <div class="counter-actions">
          <button type="button" class="button send" data-action="skip">SEND BACK <span>−${SEND_BACK_COST}</span></button>
          <button type="button" class="button serve" data-action="serve" ${ready ? '' : 'disabled'}>SERVE <span>ENTER</span></button>
        </div>
        <p class="counter-controls">CLICK TILES OR TYPE <b>·</b> BACKSPACE TO UNDO <b>·</b> ESC TO CLEAR</p>
      </section>
    </main>`;
}

export function updatePatience(root, shift) {
  const bar = root.querySelector('#patience');
  if (!bar || !shift.order) return;
  bar.value = patienceRatio(shift);
  bar.classList.toggle('urgent', bar.value < 0.25);
  const seconds = root.querySelector('#seconds');
  const label = `${Math.ceil(shift.remaining / 1000)} SEC`;
  if (seconds.textContent !== label) seconds.textContent = label;
}

export function endScreen(shift) {
  const { grade, served, coins, longest, best, feats } = debrief(shift);
  return `${header()}
    <main class="ending">
      <article class="paper receipt">
        <div class="ticket-kicker">SHIFT RECEIPT</div>
        <h1 tabindex="-1">SHIFT COMPLETE</h1>
        <div class="grade"><span>GRADE</span> <strong>${grade}</strong></div>
        <dl class="totals">
          <div><dt>ORDERS SERVED</dt><dd>${served}/${SHIFT_LENGTH}</dd></div>
          <div><dt>COINS EARNED</dt><dd>${number(coins)}</dd></div>
          <div><dt>BEST WORD</dt><dd>${best ? `${best.word} <small>+${best.points} PTS</small>` : '—'}</dd></div>
          <div><dt>LONGEST STREAK</dt><dd>${longest}</dd></div>
        </dl>
        <div class="feats">${feats.length
          ? feats.slice(0, 2).map(({ label, count }) => `<span>${label} ×${count}</span>`).join('')
          : '<span>NO FEATS EARNED</span>'}</div>
      </article>
      <div class="restart">
        <button type="button" class="button light" data-action="next">NEXT SHIFT <span>(NEW SEED)</span></button>
        <button type="button" class="button send" data-action="replay">REPLAY THIS SHIFT</button>
      </div>
    </main>`;
}

function scriptServe(shift) {
  tick(shift, shift.remaining / 5);
  for (const letter of shift.order.target) typeLetter(shift, letter);
  if (!serve(shift)) throw new Error('Scripted order could not be served');
}

function coverShift(seed) {
  const rack = shuffle([...'STAPLEMON'], mulberry32(seed));
  const special = verifiedOrder('STAMP', rack, [
    { kind: 'length', value: 5 }, { kind: 'start', value: 'S' }, { kind: 'no', value: 'E' },
  ]);
  const shift = startShift(seed, { 5: special });
  while (shift.index < 5) scriptServe(shift);
  tick(shift, shift.remaining - 1450);
  for (const letter of 'STAPLE') typeLetter(shift, letter);
  return shift;
}

function rushShift(seed) {
  const rack = shuffle([...'COFFEERST'], mulberry32(seed));
  const special = verifiedOrder('COFFEE', rack, [
    { kind: 'length', value: 6 }, { kind: 'start', value: 'C' },
    { kind: 'double' }, { kind: 'vowels', value: 3 },
  ]);
  const shift = startShift(seed, { 8: special });
  tick(shift, shift.remaining);
  while (shift.index < 8) scriptServe(shift);
  tick(shift, 6800);
  for (const letter of 'COFFE') typeLetter(shift, letter);
  return shift;
}

function heroCoverShift(seed) {
  let shift = startShift(seed);
  let orderIndex = shift.orders.findIndex(order => order.target.length >= 8);
  if (orderIndex < 0) {
    shift = startShift(190);
    orderIndex = shift.orders.findIndex(order => order.target.length >= 8);
  }
  while (shift.index < orderIndex) scriptServe(shift);
  tick(shift, 2800);
  for (const letter of shift.order.target) typeLetter(shift, letter);
  return shift;
}

function endShift(seed) {
  const shift = startShift(seed);
  while (shift.order) {
    if (shift.index === 6) tick(shift, shift.remaining);
    else scriptServe(shift);
  }
  return shift;
}

export function frozenScreen(shot, seed) {
  if (shot === 'howto') return { html: howToScreen() };
  if (shot === 'end') return { html: endScreen(endShift(seed)) };
  if (shot === 'cover2') {
    const shift = heroCoverShift(seed);
    return { shift, html: counterScreen(shift, '', true) };
  }
  if (shot !== 'cover' && shot !== 'rush') return null;
  const shift = shot === 'cover' ? coverShift(seed) : rushShift(seed);
  return { shift, html: counterScreen(shift, shot === 'cover' ? 'ONE LETTER WRONG!' : '') };
}
