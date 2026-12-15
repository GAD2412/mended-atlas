/** Ease-out cubic alpha curve (1 -> 0) for fading a mended patch out. */
export function fadeOutPatch(progress) {
  const t = Math.max(0, Math.min(1, progress));
  const eased = 1 - Math.pow(1 - t, 3);
  return 1 - eased;
}

/** Compose Picture B = base + active unfound patches + active fading mend patches. */
export function composeFracturedPlate(ctx, baseImg, activeDiffs, foundSet, patchMap, mendEffects = []) {
  ctx.clearRect(0, 0, baseImg.width, baseImg.height);
  ctx.drawImage(baseImg, 0, 0);

  const mendById = new Map();
  for (const m of mendEffects) {
    mendById.set(m.diffId, m);
  }

  for (const diff of activeDiffs) {
    const patchImg = patchMap.get(diff.id);
    if (!patchImg) continue;
    const isFound = foundSet.has(diff.id);
    if (!isFound) {
      ctx.drawImage(patchImg, diff.patch.x, diff.patch.y);
      continue;
    }
    const mend = mendById.get(diff.id);
    if (mend && mend.progress < 1) {
      ctx.save();
      ctx.globalAlpha = fadeOutPatch(mend.progress);
      ctx.drawImage(patchImg, diff.patch.x, diff.patch.y);
      ctx.restore();
    }
  }
}
