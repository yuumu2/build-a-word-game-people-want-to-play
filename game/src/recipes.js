import { PANTRY, inPantry } from './wordlist.js';
import { pick } from './random.js';
import { canBuild, dealRack, RACK_SIZE } from './rack.js';

const vowels = word => word.match(/[AEIOU]/g)?.length ?? 0;
const checker = {
  length: (word, value) => word.length >= value,
  start: (word, value) => word.startsWith(value),
  end: (word, value) => word.endsWith(value),
  contains: (word, value) => word.includes(value),
  no: (word, value) => !word.includes(value),
  double: word => /(.)\1/.test(word),
  vowels: (word, value) => vowels(word) >= value,
};

const labels = {
  length: n => `${n}+ LETTERS`,
  start: letter => `STARTS WITH ${letter}`,
  end: letter => `ENDS WITH ${letter}`,
  contains: letter => `CONTAINS ${letter}`,
  no: letter => `NO ${letter}`,
  double: () => 'DOUBLE LETTER',
  vowels: n => `${n}+ VOWELS`,
};

export const satisfies = (word, { kind, value }) => checker[kind](word, value);
export const ruleLabel = ({ kind, value }) => labels[kind](value);

// Orders progress from two rules to three, then four.
const templates = [
  ['length', 'start'], ['length', 'end'], ['length', 'contains'],
  ['length', 'no'], ['length', 'double'], ['length', 'vowels'],
  ['length', 'start', 'no'], ['length', 'end', 'vowels'],
  ['length', 'contains', 'end'], ['length', 'double', 'no'],
  ['length', 'start', 'double'], ['length', 'vowels', 'contains'],
  ['length', 'start', 'no', 'end'], ['length', 'start', 'double', 'vowels'],
  ['length', 'end', 'double', 'no'], ['length', 'vowels', 'no', 'contains'],
  ['length', 'start', 'end', 'vowels'], ['length', 'end', 'double', 'contains'],
];

export const RECIPE_COUNT = templates.length;
const targets = [
  PANTRY.filter(word => word.length >= 4 && word.length <= 6),
  PANTRY.filter(word => word.length >= 5 && word.length <= 7),
  PANTRY.filter(word => word.length >= 6),
];

export function verifiedOrder(target, rack, rules) {
  if (!inPantry(target) || rack.length !== RACK_SIZE || !canBuild(target, rack) ||
      !rules.every(rule => satisfies(target, rule))) {
    throw new Error(`Unsolvable ticket for ${target}`);
  }
  return { target, rack, rules };
}

export function dealOrder(index, next) {
  const tier = Math.min(2, Math.floor(index / 4));
  const template = pick(templates.filter(kinds => kinds.length === tier + 2), next);
  const target = pick(targets[tier].filter(word => !template.includes('double') || checker.double(word)), next);
  const rack = dealRack(target, next);
  const valueFor = {
    length: () => Math.max(tier + 4, target.length - 1),
    start: () => target[0],
    end: () => target.at(-1),
    contains: () => pick([...target.slice(1, -1)], next),
    no: () => pick([...'EAIOURSTNL'].filter(letter => !target.includes(letter)), next),
    double: () => undefined,
    vowels: () => Math.min(3, vowels(target)),
  };
  const rules = template.map(kind => ({ kind, value: valueFor[kind]() }));
  return verifiedOrder(target, rack, rules);
}
