export const streakMultiplier = streak => Math.max(1, Math.min(streak, 4));

export function scoreServe(word, rules, patience, streak) {
  const base = word.length * rules.length;
  const tip = Math.ceil(6 * patience);
  const multiplier = streakMultiplier(streak);
  return { word, letters: word.length, rules: rules.length, base, tip, multiplier, points: (base + tip) * multiplier };
}

const feats = [
  ['NO-E SPECIALIST', ({ rules }) => rules.some(rule => rule.kind === 'no' && rule.value === 'E')],
  ['CHEF’S SPECIAL', ({ rules }) => rules.length === 4],
  ['DOUBLE ORDER', ({ rules }) => rules.some(rule => rule.kind === 'double')],
  ['QUICK SERVICE', ({ result }) => result.tip >= 5],
];

export function countFeats(serves) {
  return feats.map(([label, earned]) => ({ label, count: serves.filter(earned).length }))
    .filter(feat => feat.count > 0)
    .sort((a, b) => b.count - a.count);
}

export function letterGrade(score) {
  if (score >= 900) return 'S';
  if (score >= 650) return 'A';
  if (score >= 350) return 'B';
  return 'C';
}
