import { dealOrder, satisfies } from './recipes.js';
import { mulberry32 } from './random.js';
import { tilesFor } from './rack.js';
import { inPantry } from './wordlist.js';
import { countFeats, letterGrade, scoreServe } from './scoring.js';

export const SHIFT_LENGTH = 12;
export const BURN_LIMIT = 3;
export const SEND_BACK_COST = 15;
export const patienceFor = index => [30, 24, 18][Math.floor(index / 4)] * 1000;
export const builtWord = shift => shift.placed.map(index => shift.order.rack[index]).join('');
export const patienceRatio = shift => shift.remaining / patienceFor(shift.index);

export function canServe(shift) {
  if (!shift.order) return false;
  const word = builtWord(shift);
  return inPantry(word) && shift.order.rules.every(rule => satisfies(word, rule));
}

export function startShift(seed, specialOrders = {}) {
  const next = mulberry32(seed);
  const orders = Array.from({ length: SHIFT_LENGTH }, (_, index) => {
    const order = dealOrder(index, next);
    return specialOrders[index] ?? order;
  });
  return {
    seed, orders, order: orders[0], index: 0, remaining: patienceFor(0),
    placed: [], coins: 0, streak: 0, longest: 0, serves: [], burns: [],
    flash: null, flashRemaining: 0,
  };
}

function advance(shift, flash) {
  shift.index++;
  shift.placed = [];
  shift.flash = flash;
  shift.flashRemaining = 2400;
  shift.order = shift.burns.length < BURN_LIMIT ? shift.orders[shift.index] : undefined;
  shift.remaining = shift.order ? patienceFor(shift.index) : 0;
}

export function serve(shift) {
  if (!canServe(shift)) return false;
  shift.streak++;
  shift.longest = Math.max(shift.longest, shift.streak);
  const result = scoreServe(builtWord(shift), shift.order.rules, patienceRatio(shift), shift.streak);
  shift.serves.push({ result, rules: shift.order.rules });
  shift.coins += result.points;
  advance(shift, { kind: 'serve', result });
  return true;
}

export function sendBack(shift) {
  if (!shift.order) return false;
  shift.coins -= SEND_BACK_COST;
  shift.streak = 0;
  advance(shift, { kind: 'skip' });
  return true;
}

export function tick(shift, elapsed) {
  if (!shift.order || elapsed <= 0) return false;
  let changed = false;
  if (shift.flash) {
    shift.flashRemaining -= elapsed;
    if (shift.flashRemaining <= 0) {
      shift.flash = null;
      changed = true;
    }
  }
  while (shift.order && elapsed >= shift.remaining) {
    elapsed -= shift.remaining;
    shift.burns.push({ number: shift.index + 1, rules: shift.order.rules });
    shift.streak = 0;
    advance(shift, { kind: 'burn' });
    changed = true;
  }
  if (shift.order) shift.remaining -= elapsed;
  return changed;
}

export function placeTile(shift, index) {
  if (!shift.order?.rack[index] || shift.placed.includes(index)) return false;
  shift.placed.push(index);
  return true;
}

export function typeLetter(shift, letter) {
  if (!shift.order) return false;
  const positions = tilesFor(letter.toUpperCase(), shift.order.rack, shift.placed);
  return positions ? placeTile(shift, positions.at(-1)) : false;
}

export function returnTile(shift, index) {
  const position = shift.placed.indexOf(index);
  if (position < 0) return false;
  shift.placed.splice(position, 1);
  return true;
}

export function debrief(shift) {
  const best = shift.serves.reduce((top, { result }) => !top || result.points > top.points ? result : top, null);
  return {
    grade: letterGrade(shift.coins), served: shift.serves.length, coins: shift.coins,
    best, longest: shift.longest, feats: countFeats(shift.serves),
  };
}
