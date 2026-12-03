import { pick, shuffle } from './random.js';

export const RACK_SIZE = 9;
const vowels = 'AAEEIIOOU';
const consonants = 'BBCCDDFFGGHHJKLLMMNNPPRRRSSSTTTVWWYZ';

export function dealRack(target, next) {
  const letters = [...target];
  for (let slot = letters.length; slot < RACK_SIZE; slot++) {
    letters.push(pick((slot - target.length) % 2 === 0 ? vowels : consonants, next));
  }
  return shuffle(letters, next);
}

// A tile may be used just once, including when a word has repeated letters.
export function tilesFor(word, rack, used = []) {
  const positions = [...used];
  for (const letter of word) {
    const index = rack.findIndex((tile, slot) => tile === letter && !positions.includes(slot));
    if (index < 0) return null;
    positions.push(index);
  }
  return positions;
}

export const canBuild = (word, rack) => tilesFor(word, rack) !== null;
