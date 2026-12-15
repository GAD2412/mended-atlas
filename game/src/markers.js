/** Draw numbered gold ink rings on BOTH panels for every found difference. */
export function drawFoundMarkers(ctx, panel, activeDiffs, foundIds, toScreenRect) {
  const byId = new Map(activeDiffs.map((d) => [d.id, d]));

  foundIds.forEach((id, index) => {
    const diff = byId.get(id);
    if (!diff) return;
    const rect = panel === 'B' && diff.regionB ? diff.regionB : diff.regionA;
    const [sx, sy, sw, sh] = toScreenRect(rect);
    const cx = sx + sw / 2;
    const cy = sy + sh / 2;
    const radius = Math.max(22, Math.min(72, Math.max(sw, sh) * 0.56 + 6));

    ctx.save();
    // 2 px dark ink outline outside and inside the 5 px gold stroke for high contrast at 0.6x
    ctx.strokeStyle = 'rgba(14, 17, 26, 0.92)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#f5c84c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    // 28 px numbered gold-and-ink badge
    const badgeR = 14;
    const bx = Math.min(ctx.canvas.width - badgeR - 4, cx + radius * 0.72);
    const by = Math.max(badgeR + 4, cy - radius * 0.72);
    ctx.fillStyle = '#141926';
    ctx.beginPath();
    ctx.arc(bx, by, badgeR + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5c84c';
    ctx.beginPath();
    ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#141926';
    ctx.font = '800 17px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(index + 1), bx, by + 1);
    ctx.restore();
  });
}

/** Draw fading red ink crosses (4 px stroke) for wrong clicks. */
export function drawMissCross(ctx, misses, panel, toScreenRect) {
  for (const miss of misses) {
    if (miss.panel !== panel || miss.life <= 0) continue;
    const alpha = Math.max(0, Math.min(1, miss.life / 1.2));
    const [sx, sy] = toScreenRect([miss.x, miss.y, 0, 0]);
    const arm = 15;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(16, 12, 14, 0.85)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(sx - arm, sy - arm);
    ctx.lineTo(sx + arm, sy + arm);
    ctx.moveTo(sx + arm, sy - arm);
    ctx.lineTo(sx - arm, sy + arm);
    ctx.stroke();

    ctx.strokeStyle = '#ef4c43';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx - arm, sy - arm);
    ctx.lineTo(sx + arm, sy + arm);
    ctx.moveTo(sx + arm, sy - arm);
    ctx.lineTo(sx - arm, sy + arm);
    ctx.stroke();
    ctx.restore();
  }
}
