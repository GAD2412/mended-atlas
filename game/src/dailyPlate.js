/** Convert a Date into YYYY-MM-DD and a deterministic integer seed. */
export function getDailySeed(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const dateLabel = `${y}-${m}-${d}`;
  let hash = 2166136261;
  for (let i = 0; i < dateLabel.length; i++) {
    hash ^= dateLabel.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return { seed: hash >>> 0, dateLabel };
}

/** Choose today's deterministic plate and seed from the available catalog. */
export function getDailyPlateSelection(catalog, date = new Date()) {
  const { seed, dateLabel } = getDailySeed(date);
  const idx = catalog.length > 0 ? seed % catalog.length : 0;
  return {
    plateId: catalog[idx]?.id ?? 'plate1',
    seed,
    dateLabel,
  };
}
