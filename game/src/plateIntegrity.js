function rectsOverlap(a, b) {
  return !(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1]);
}

/** Verify patch image bounds fit inside plate size and diff regions do not overlap; filters bad diffs. */
export function verifyPlatePatches(manifest, patchMap) {
  const [w, h] = manifest.size ?? [1200, 800];
  const validDiffs = [];
  const skipped = [];
  const acceptedRects = [];

  for (const diff of manifest.diffs ?? []) {
    const img = patchMap.get(diff.id);
    const px = diff.patch?.x ?? -1;
    const py = diff.patch?.y ?? -1;
    const pw = img?.naturalWidth ?? img?.width ?? 0;
    const ph = img?.naturalHeight ?? img?.height ?? 0;
    if (!img || px < 0 || py < 0 || pw <= 0 || ph <= 0 || px + pw > w || py + ph > h) {
      skipped.push({ id: diff.id, reason: 'patch bounds out of range' });
      continue;
    }
    const ownRects = diff.regionB && (diff.regionB[0] !== diff.regionA[0] || diff.regionB[1] !== diff.regionA[1])
      ? [diff.regionA, diff.regionB]
      : [diff.regionA];
    const overlaps = ownRects.some((r) => acceptedRects.some((prev) => rectsOverlap(r, prev)));
    if (overlaps) {
      skipped.push({ id: diff.id, reason: 'region overlaps another diff' });
      continue;
    }
    acceptedRects.push(...ownRects);
    validDiffs.push(diff);
  }

  if (skipped.length > 0) {
    console.warn(`[plateIntegrity] skipped ${skipped.length} diff(s):`, skipped);
  }
  return { validDiffs, skipped };
}
