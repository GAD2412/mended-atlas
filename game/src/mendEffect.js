export const MEND_DURATION = 0.9;

/** Create a 0.9 s gold-seam restoration animation for a found difference. */
export function createMendEffect(diff) {
  return {
    diffId: diff.id,
    region: diff.regionB ?? diff.regionA,
    elapsed: 0,
    duration: MEND_DURATION,
    progress: 0,
  };
}

/** Advance active mend effects and prune completed ones. */
export function updateMendEffects(effects, dt) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const m = effects[i];
    m.elapsed += dt;
    m.progress = Math.min(1, m.elapsed / m.duration);
    if (m.elapsed >= m.duration) {
      effects.splice(i, 1);
    }
  }
}

/** Draw luminous gold seam sweep across the mending region on the Fractured Plate. */
export function drawMendEffects(ctx, effects, toScreenRect) {
  for (const m of effects) {
    const [sx, sy, sw, sh] = toScreenRect(m.region);
    const t = m.progress;
    const alpha = Math.sin(Math.min(1, t) * Math.PI);
    const pad = 12;
    const x0 = sx - pad;
    const y0 = sy - pad;
    const w = sw + pad * 2;
    const h = sh + pad * 2;
    const sweepX = x0 + w * t;

    ctx.save();
    ctx.globalAlpha = Math.max(0.25, alpha);

    // Warm golden restoration aura
    const aura = ctx.createRadialGradient(
      sx + sw / 2,
      sy + sh / 2,
      4,
      sx + sw / 2,
      sy + sh / 2,
      Math.max(w, h) * 0.72,
    );
    aura.addColorStop(0, 'rgba(255, 228, 122, 0.55)');
    aura.addColorStop(0.6, 'rgba(245, 196, 68, 0.22)');
    aura.addColorStop(1, 'rgba(245, 196, 68, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(x0 - 16, y0 - 16, w + 32, h + 32);

    // Sweeping gold seam filament
    const grad = ctx.createLinearGradient(sweepX - 18, y0, sweepX + 18, y0);
    grad.addColorStop(0, 'rgba(245, 200, 76, 0)');
    grad.addColorStop(0.5, 'rgba(255, 244, 178, 0.98)');
    grad.addColorStop(1, 'rgba(245, 200, 76, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x0, y0, w, h);

    ctx.strokeStyle = 'rgba(255, 232, 132, 0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sweepX, y0);
    ctx.lineTo(sweepX + Math.sin(t * 9) * 5, y0 + h * 0.5);
    ctx.lineTo(sweepX, y0 + h);
    ctx.stroke();

    ctx.restore();
  }
}
