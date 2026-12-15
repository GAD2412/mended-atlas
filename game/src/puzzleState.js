import { drawActiveDifferences } from './differencePool.js';
import { scoreFind } from './scoring.js';

/** Authoritative puzzle state tracking active, found, dormant, spreads, misses, and streak. */
export function createPuzzleState(plate, seed = 104729, mode = 'expedition') {
  const activeCount = plate.activeStart ?? 6;
  const drawn = drawActiveDifferences(plate.diffs, seed, activeCount);
  return {
    plateId: plate.id,
    mode,
    seed,
    active: drawn.active.map((d) => ({ ...d, fromSpread: false })),
    dormant: drawn.dormant.map((d) => ({ ...d })),
    foundIds: [],
    foundSet: new Set(),
    spreads: 0,
    misses: 0,
    streak: 0,
    score: 0,
    elapsedSeconds: 0,
    finished: false,
  };
}

/** Return unfound active diffs in order. */
export function getRemainingActive(state) {
  return state.active.filter((d) => !state.foundSet.has(d.id));
}

/** Mark an active unfound diff as found; ignores already-found or non-active diffs. */
export function recordFind(state, diffId) {
  if (state.finished || state.foundSet.has(diffId)) {
    return { accepted: false, points: 0, finished: state.finished };
  }
  const diff = state.active.find((d) => d.id === diffId);
  if (!diff) {
    return { accepted: false, points: 0, finished: state.finished };
  }
  state.foundSet.add(diffId);
  state.foundIds.push(diffId);
  state.streak += 1;
  const points = scoreFind(state.streak);
  state.score += points;
  state.finished = getRemainingActive(state).length === 0;
  return {
    accepted: true,
    diff,
    findNumber: state.foundIds.length,
    points,
    finished: state.finished,
  };
}

/** Record a wrong click: increments misses and resets streak. */
export function recordMiss(state) {
  if (state.finished) return state.misses;
  state.misses += 1;
  state.streak = 0;
  return state.misses;
}

/** Activate the next dormant diff on a Spreading Fracture event. */
export function applySpread(state) {
  if (state.finished || state.dormant.length === 0) {
    return null;
  }
  const next = state.dormant.shift();
  const activated = { ...next, fromSpread: true };
  state.active.push(activated);
  state.spreads += 1;
  return activated;
}

/** True when every active diff has been found. */
export function isPuzzleFinished(state) {
  return state.finished;
}
