export const LENS_MAGNIFICATION = 2.5;
export const LENS_RADIUS_PX = 72;

/** Create circular 2.5x magnifier lens state. */
export function createLensState() {
  return {
    active: false,
    x: 600,
    y: 400,
    magnification: LENS_MAGNIFICATION,
  };
}

/** Toggle lens on/off (preserving current focus point). */
export function toggleLens(lensState, forceValue) {
  lensState.active = typeof forceValue === 'boolean' ? forceValue : !lensState.active;
  return lensState.active;
}

/** Move lens focus point in 1200x800 image coordinates. */
export function moveLens(lensState, imgX, imgY, imageSize = [1200, 800]) {
  lensState.x = Math.max(0, Math.min(imageSize[0], imgX));
  lensState.y = Math.max(0, Math.min(imageSize[1], imgY));
}

/** Draw circular 2.5x brass-rimmed magnifier lens at the same image spot on a panel. */
export function drawMagnifierLens(ctx, source, lensState, canvasW, canvasH, view) {
  if (!lensState.active) return;
  const [imgW, imgH] = view.imageSize;
  const visW = imgW / view.zoom;
  const visH = imgH / view.zoom;
  const cx = ((lensState.x - view.panX) / visW) * canvasW;
  const cy = ((lensState.y - view.panY) / visH) * canvasH;
  const r = LENS_RADIUS_PX;

  // Source sample window in image pixels
  const sampleW = (r * 2 * visW) / (canvasW * lensState.magnification);
  const sampleH = (r * 2 * visH) / (canvasH * lensState.magnification);
  const sx = Math.max(0, Math.min(imgW - sampleW, lensState.x - sampleW / 2));
  const sy = Math.max(0, Math.min(imgH - sampleH, lensState.y - sampleH / 2));

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.fillStyle = '#151925';
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(source, sx, sy, sampleW, sampleH, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();

  // Subtle brass bezel + crosshair center pip
  ctx.strokeStyle = '#131722';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#f3c652';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#141926';
  ctx.fillRect(cx - 22, cy + r - 11, 44, 18);
  ctx.strokeStyle = '#f3c652';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - 22, cy + r - 11, 44, 18);
  ctx.fillStyle = '#f8e3a1';
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('2.5×', cx, cy + r - 2);
  ctx.restore();
}
