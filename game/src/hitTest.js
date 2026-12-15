export const HIT_PADDING_PX = 10;

/** Convert normalized/display panel pointer coordinates into 1200x800 image coordinates, zoom-aware. */
export function pointerToImageCoords(panelX, panelY, displayW, displayH, view = { zoom: 1, panX: 0, panY: 0 }, imageSize = [1200, 800]) {
  const [imgW, imgH] = imageSize;
  const zoom = view?.zoom ?? 1;
  const panX = view?.panX ?? 0;
  const panY = view?.panY ?? 0;
  const nx = Math.max(0, Math.min(1, panelX / displayW));
  const ny = Math.max(0, Math.min(1, panelY / displayH));
  const visW = imgW / zoom;
  const visH = imgH / zoom;
  return {
    x: panX + nx * visW,
    y: panY + ny * visH,
  };
}

function pointInRect(x, y, rect, pad) {
  const [rx, ry, rw, rh] = rect;
  return x >= rx - pad && x <= rx + rw + pad && y >= ry - pad && y <= ry + rh + pad;
}

/** Test if image coords (x, y) on `panel` ('A' or 'B') hit an unfound active diff (10 px padding). */
export function hitDifference(panel, x, y, diffs, foundSet = new Set(), pad = HIT_PADDING_PX) {
  let best = null;
  let bestDist2 = Infinity;
  for (const diff of diffs) {
    if (foundSet.has(diff.id)) continue;
    const regions = panel === 'A'
      ? [diff.regionA]
      : (diff.regionB && diff.regionB !== diff.regionA ? [diff.regionB, diff.regionA] : [diff.regionB ?? diff.regionA]);
    // For move diffs, clicking either the old spot or new spot on either panel is fair
    const candidates = diff.type === 'move' ? [diff.regionA, diff.regionB] : regions;
    for (const r of candidates) {
      if (!r || !pointInRect(x, y, r, pad)) continue;
      const cx = r[0] + r[2] / 2;
      const cy = r[1] + r[3] / 2;
      const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d2 < bestDist2) {
        bestDist2 = d2;
        best = diff;
      }
    }
  }
  return best;
}

/** True if image coords (x, y) on `panel` fall on an already-found difference. */
export function isClickOnFound(panel, x, y, diffs, foundSet = new Set(), pad = HIT_PADDING_PX) {
  for (const diff of diffs) {
    if (!foundSet.has(diff.id)) continue;
    const candidates = diff.type === 'move'
      ? [diff.regionA, diff.regionB]
      : [panel === 'B' && diff.regionB ? diff.regionB : diff.regionA];
    for (const r of candidates) {
      if (r && pointInRect(x, y, r, pad)) return true;
    }
  }
  return false;
}
