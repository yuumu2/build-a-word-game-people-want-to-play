export function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = (items, next) => items[Math.floor(next() * items.length)];

export function shuffle(items, next) {
  for (let end = items.length - 1; end > 0; end--) {
    const other = Math.floor(next() * (end + 1));
    [items[end], items[other]] = [items[other], items[end]];
  }
  return items;
}
