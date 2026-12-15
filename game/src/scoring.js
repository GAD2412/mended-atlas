/** Award points for a find with streak multiplier. */
export function scoreFind(streak) {
  const safeStreak = Math.max(1, streak);
  return 250 + (safeStreak - 1) * 100;
}

/** Compute star rating: gold = 0 spreads, silver = <=1 spread & <=3 misses, else bronze. */
export function computeStars(spreads, misses, mode = 'expedition') {
  if (mode === 'relaxed') return misses <= 2 ? 3 : 2;
  if (spreads === 0) return 3;
  if (spreads <= 1 && misses <= 3) return 2;
  return 1;
}

/** Format numeric score with locale thousands separators. */
export function formatScore(score) {
  return Math.max(0, Math.round(score)).toLocaleString('en-US');
}
