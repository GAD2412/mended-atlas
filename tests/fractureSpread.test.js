import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFractureState,
  tickFracture,
  pushBackFracture,
  advanceFracture,
  MAX_SPREADS,
} from '../game/src/fractureSpread.js';

test('fracture ticks to spread, respects max cap of 3, and supports push-back and miss advance', () => {
  const st = createFractureState(30, MAX_SPREADS);
  assert.equal(tickFracture(st, 20, true).spreadTriggered, false);
  assert.equal(st.elapsed, 20);

  pushBackFracture(st, 8);
  assert.equal(st.elapsed, 12);

  pushBackFracture(st, 50);
  assert.equal(st.elapsed, 0);

  // Trigger 3 spreads via tick + miss advance
  assert.equal(tickFracture(st, 30, true).spreadTriggered, true);
  assert.equal(st.spreads, 1);
  assert.ok(st.bannerTimer > 0);

  advanceFracture(st, 4, true);
  assert.equal(st.elapsed, 4);
  assert.equal(tickFracture(st, 26, true).spreadTriggered, true);
  assert.equal(st.spreads, 2);

  assert.equal(tickFracture(st, 30, true).spreadTriggered, true);
  assert.equal(st.spreads, 3);

  // 4th spread blocked by cap 3
  assert.equal(tickFracture(st, 40, true).spreadTriggered, false);
  assert.equal(st.spreads, 3);
});
