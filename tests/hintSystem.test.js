import test from 'node:test';
import assert from 'node:assert/strict';
import { createHintState, triggerHint, syncHintWithFound } from '../game/src/hintSystem.js';

test('hintSystem targets only active unfound diffs and skips found diffs', () => {
  const diffs = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const found = new Set([1]);
  const hs = createHintState(3);

  const h1 = triggerHint(hs, diffs, found);
  assert.equal(h1.diffId, 2);
  assert.equal(h1.step, 1);
  assert.equal(hs.remaining, 2);

  // Advancing same hint steps 1 -> 2 -> 3 without consuming extra hint
  assert.equal(triggerHint(hs, diffs, found).step, 2);
  assert.equal(triggerHint(hs, diffs, found).step, 3);
  assert.equal(hs.remaining, 2);

  // Finding diff 2 clears hint and next hint jumps to diff 3
  found.add(2);
  syncHintWithFound(hs, found);
  assert.equal(hs.activeHint, null);

  const h2 = triggerHint(hs, diffs, found);
  assert.equal(h2.diffId, 3);
  assert.equal(h2.step, 1);
  assert.equal(hs.remaining, 1);
});
