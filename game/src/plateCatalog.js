const SHIPPED_PLATES = [
  { id: 'plate1', roman: 'I', shortTitle: 'LANTERN HARBOR', title: 'Lantern Harbor Market', tier: 1, tierName: 'EASY' },
  { id: 'plate2', roman: 'II', shortTitle: 'GLASSHOUSE BOTANICA', title: 'Glasshouse Botanica', tier: 1, tierName: 'EASY' },
];

/** Return ordered catalog metadata for the plates shipped in this build. */
export function getPlateCatalog() {
  return SHIPPED_PLATES.map((p) => ({ ...p }));
}

/** True if plate is unlocked (Plate I always unlocked; later plates unlock on previous completion or Relaxed mode). */
export function isPlateUnlocked(plateId, save, mode = 'expedition') {
  if (mode === 'relaxed') return true;
  if (plateId === SHIPPED_PLATES[0].id) return true;
  return Boolean(save?.unlockedIds?.includes(plateId));
}

/** Load real plate manifests and compute true plate and difference counts. */
export async function loadCatalogTotals() {
  const entries = [];
  let totalPoolDiffs = 0;
  for (const meta of SHIPPED_PLATES) {
    const res = await fetch(`plates/${meta.id}/plate.json`);
    if (!res.ok) continue;
    const manifest = await res.json();
    const poolSize = Array.isArray(manifest.diffs) ? manifest.diffs.length : 0;
    totalPoolDiffs += poolSize;
    entries.push({
      ...meta,
      poolSize,
      activeStart: manifest.activeStart ?? 6,
      spreadSeconds: manifest.spreadSeconds ?? 30,
      manifest,
    });
  }
  return {
    plateCount: entries.length,
    totalPoolDiffs,
    plates: entries,
  };
}
