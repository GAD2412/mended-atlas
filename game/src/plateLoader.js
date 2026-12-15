import { verifyPlatePatches } from './plateIntegrity.js';

function loadDecodedImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') await img.decode();
      } catch {
        // Already loaded; safe to use directly
      }
      resolve(img);
    };
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

/** Load plate.json, base.webp, and all lossless patches, decoding and checking integrity before play. */
export async function loadPlateBundle(plateId) {
  const baseUrl = `plates/${plateId}`;
  const res = await fetch(`${baseUrl}/plate.json`);
  if (!res.ok) {
    throw new Error(`Failed to load manifest for ${plateId} (${res.status})`);
  }
  const manifest = await res.json();
  const baseImg = await loadDecodedImage(`${baseUrl}/base.webp`);

  const rawPatchMap = new Map();
  await Promise.all(
    manifest.diffs.map(async (diff) => {
      const img = await loadDecodedImage(`${baseUrl}/${diff.patch.file}`);
      rawPatchMap.set(diff.id, img);
    }),
  );

  const { validDiffs, skipped } = verifyPlatePatches(manifest, rawPatchMap);
  const validIds = new Set(validDiffs.map((d) => d.id));
  const patchMap = new Map();
  for (const [id, img] of rawPatchMap.entries()) {
    if (validIds.has(id)) patchMap.set(id, img);
  }

  return {
    manifest: { ...manifest, diffs: validDiffs },
    baseImg,
    patchMap,
    skipped,
  };
}
