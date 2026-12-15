export const MAX_SPREADS = 3;
export const FIND_PUSHBACK_SECONDS = 8;
export const MISS_ADVANCE_SECONDS = 4;

/** Create initial Spreading Fracture meter state for a plate run. */
export function createFractureState(spreadSeconds = 30, maxSpreads = MAX_SPREADS) {
  return {
    elapsed: 0,
    spreadSeconds,
    spreads: 0,
    maxSpreads,
    bannerTimer: 0,
    crackFlash: 0,
  };
}

/** Advance fracture meter by `dt` seconds; fires spread when full (capped at maxSpreads). */
export function tickFracture(state, dt, canSpread = true) {
  if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  if (state.crackFlash > 0) state.crackFlash = Math.max(0, state.crackFlash - dt);
  if (!canSpread || state.spreads >= state.maxSpreads) {
    return { spreadTriggered: false };
  }
  state.elapsed += dt;
  if (state.elapsed >= state.spreadSeconds) {
    return spreadFracture(state);
  }
  return { spreadTriggered: false };
}

/** Trigger a spread event if below cap; resets meter and lights banner + frame flash. */
export function spreadFracture(state) {
  if (state.spreads >= state.maxSpreads) {
    state.elapsed = Math.min(state.elapsed, state.spreadSeconds);
    return { spreadTriggered: false };
  }
  state.spreads += 1;
  state.elapsed = 0;
  state.bannerTimer = 2.6;
  state.crackFlash = 1.0;
  return { spreadTriggered: true, spreadCount: state.spreads };
}

/** Push the fracture meter back on a correct find (never below 0). */
export function pushBackFracture(state, seconds = FIND_PUSHBACK_SECONDS) {
  state.elapsed = Math.max(0, state.elapsed - seconds);
  return state.elapsed;
}

/** Advance the fracture meter on a wrong click; triggers spread if full and allowed. */
export function advanceFracture(state, seconds = MISS_ADVANCE_SECONDS, canSpread = true) {
  return tickFracture(state, seconds, canSpread);
}
