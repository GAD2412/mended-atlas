export const MAX_HINTS = 3;

/** Create hint state (3 hints per plate, 3 progressive steps). */
export function createHintState(maxHints = MAX_HINTS) {
  return {
    remaining: maxHints,
    maxHints,
    activeHint: null,
  };
}

/** Trigger or step a hint on the next unfound active diff; skips already-found diffs. */
export function triggerHint(hintState, activeDiffs, foundSet) {
  const unfound = activeDiffs.filter((d) => !foundSet.has(d.id));
  if (unfound.length === 0) {
    hintState.activeHint = null;
    return null;
  }

  // If current hint target is still unfound and below step 3, advance step without extra cost
  if (hintState.activeHint && !foundSet.has(hintState.activeHint.diffId)) {
    const target = unfound.find((d) => d.id === hintState.activeHint.diffId);
    if (target && hintState.activeHint.step < 3) {
      hintState.activeHint = {
        diffId: target.id,
        step: hintState.activeHint.step + 1,
        diff: target,
        pulse: 0,
      };
      return hintState.activeHint;
    }
  }

  if (hintState.remaining <= 0) {
    return hintState.activeHint && !foundSet.has(hintState.activeHint.diffId) ? hintState.activeHint : null;
  }

  const target = unfound[0];
  hintState.remaining -= 1;
  hintState.activeHint = {
    diffId: target.id,
    step: 1,
    diff: target,
    pulse: 0,
  };
  return hintState.activeHint;
}

/** Clear active hint if its target diff was just found. */
export function syncHintWithFound(hintState, foundSet) {
  if (hintState.activeHint && foundSet.has(hintState.activeHint.diffId)) {
    hintState.activeHint = null;
  }
}

/** Draw progressive hint overlay (step 1: broad box, step 2: narrow box, step 3: pulse ring). */
export function drawHintOverlay(ctx, hintState, timeSeconds, toScreenRect) {
  const hint = hintState.activeHint;
  if (!hint) return;
  const { diff, step } = hint;
  const pulse = 0.65 + 0.35 * Math.sin(timeSeconds * 6.0);

  ctx.save();
  if (step === 1) {
    const [hx, hy, hw, hh] = toScreenRect(diff.hint);
    ctx.strokeStyle = `rgba(244, 198, 78, ${0.75 * pulse})`;
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 6]);
    ctx.strokeRect(hx, hy, hw, hh);
    ctx.fillStyle = `rgba(244, 198, 78, ${0.12 * pulse})`;
    ctx.fillRect(hx, hy, hw, hh);
  } else if (step === 2) {
    const [rx, ry, rw, rh] = toScreenRect(diff.regionA);
    const pad = Math.max(14, Math.min(rw, rh) * 0.45);
    ctx.strokeStyle = `rgba(255, 214, 92, ${0.9 * pulse})`;
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 4]);
    ctx.strokeRect(rx - pad, ry - pad, rw + pad * 2, rh + pad * 2);
    ctx.fillStyle = `rgba(255, 214, 92, ${0.16 * pulse})`;
    ctx.fillRect(rx - pad, ry - pad, rw + pad * 2, rh + pad * 2);
  } else {
    const [rx, ry, rw, rh] = toScreenRect(diff.regionA);
    const cx = rx + rw / 2;
    const cy = ry + rh / 2;
    const r = Math.max(rw, rh) * (0.62 + 0.14 * Math.sin(timeSeconds * 7.0));
    ctx.strokeStyle = `rgba(255, 224, 110, 0.95)`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
