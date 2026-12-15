import { drawFoundMarkers, drawMissCross } from './markers.js';
import { drawMendEffects } from './mendEffect.js';
import { drawHintOverlay } from './hintSystem.js';
import { drawMagnifierLens } from './magnifierLens.js';

/** Create synchronized panel viewport state for zoom 1x/2x/3x and pan. */
export function createPanelView(imageSize = [1200, 800]) {
  return {
    zoom: 1,
    panX: 0,
    panY: 0,
    imageSize,
  };
}

function clampPan(view) {
  const [imgW, imgH] = view.imageSize;
  const visW = imgW / view.zoom;
  const visH = imgH / view.zoom;
  view.panX = Math.max(0, Math.min(imgW - visW, view.panX));
  view.panY = Math.max(0, Math.min(imgH - visH, view.panY));
}

/** Set zoom level (1, 2, or 3) centered on current view center. */
export function setZoom(view, nextZoom) {
  const z = Math.max(1, Math.min(3, nextZoom));
  const [imgW, imgH] = view.imageSize;
  const cx = view.panX + imgW / (2 * view.zoom);
  const cy = view.panY + imgH / (2 * view.zoom);
  view.zoom = z;
  view.panX = cx - imgW / (2 * z);
  view.panY = cy - imgH / (2 * z);
  clampPan(view);
}

/** Pan both synchronized panels by delta in image pixels. */
export function panBy(view, dx, dy) {
  if (view.zoom <= 1) return;
  view.panX += dx;
  view.panY += dy;
  clampPan(view);
}

/** Reset zoom to 1x and pan to origin. */
export function resetView(view) {
  view.zoom = 1;
  view.panX = 0;
  view.panY = 0;
}

/** Convert an image-space rect [x,y,w,h] into canvas display coords. */
export function imageToScreenRect(rect, canvasW, canvasH, view) {
  const [imgW, imgH] = view.imageSize;
  const visW = imgW / view.zoom;
  const visH = imgH / view.zoom;
  const sx = canvasW / visW;
  const sy = canvasH / visH;
  return [
    (rect[0] - view.panX) * sx,
    (rect[1] - view.panY) * sy,
    rect[2] * sx,
    rect[3] * sy,
  ];
}

function drawCrosshair(ctx, crosshair, canvasW, canvasH, view) {
  if (!crosshair || !crosshair.visible) return;
  const [sx, sy] = imageToScreenRect([crosshair.x, crosshair.y, 0, 0], canvasW, canvasH, view);
  ctx.save();
  ctx.strokeStyle = 'rgba(18, 22, 34, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(sx, sy, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffd56b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, 14, 0, Math.PI * 2);
  ctx.moveTo(sx - 20, sy);
  ctx.lineTo(sx - 6, sy);
  ctx.moveTo(sx + 6, sy);
  ctx.lineTo(sx + 20, sy);
  ctx.moveTo(sx, sy - 20);
  ctx.lineTo(sx, sy - 6);
  ctx.moveTo(sx, sy + 6);
  ctx.lineTo(sx, sy + 20);
  ctx.stroke();
  ctx.restore();
}

/** Draw both True Plate (A) and Fractured Plate (B) with identical transform and overlays. */
export function renderPanels({
  ctxA,
  ctxB,
  canvasA,
  canvasB,
  sourceA,
  sourceB,
  view,
  state,
  mendEffects,
  misses,
  hintState,
  lensState,
  crosshair,
  timeSeconds,
}) {
  const [imgW, imgH] = view.imageSize;
  const visW = imgW / view.zoom;
  const visH = imgH / view.zoom;

  const panels = [
    { id: 'A', ctx: ctxA, canvas: canvasA, source: sourceA },
    { id: 'B', ctx: ctxB, canvas: canvasB, source: sourceB },
  ];

  for (const p of panels) {
    const cw = p.canvas.width;
    const ch = p.canvas.height;
    const toScreenRect = (rect) => imageToScreenRect(rect, cw, ch, view);
    p.ctx.clearRect(0, 0, cw, ch);
    p.ctx.drawImage(p.source, view.panX, view.panY, visW, visH, 0, 0, cw, ch);

    if (p.id === 'B') {
      drawMendEffects(p.ctx, mendEffects, toScreenRect);
    }
    drawFoundMarkers(p.ctx, p.id, state.active, state.foundIds, toScreenRect);
    drawMissCross(p.ctx, misses, p.id, toScreenRect);
    drawHintOverlay(p.ctx, hintState, timeSeconds, toScreenRect);

    if (crosshair && crosshair.activePanel === p.id) {
      drawCrosshair(p.ctx, crosshair, cw, ch, view);
    }
    drawMagnifierLens(p.ctx, p.source, lensState, cw, ch, view);
  }
}
