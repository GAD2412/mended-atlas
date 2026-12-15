import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPuzzleState,
  getRemainingActive,
  recordFind,
  recordMiss,
  applySpread,
  isPuzzleFinished,
} from '../game/src/puzzleState.js';

const plate = {
  id: 'plate1',
  activeStart: 6,
  diffs: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, label: `Diff ${i + 1}` })),
};

test('puzzleState tracks active/dormant, prevents double-scoring, and includes spreads in completion', () => {
  const st = createPuzzleState(plate, 777, 'expedition');
  assert.equal(st.active.length, 6);
  assert.equal(st.dormant.length, 4);

  const firstId = st.active[0].id;
  const r1 = recordFind(st, firstId);
  assert.equal(r1.accepted, true);
  assert.equal(r1.points, 250);
  assert.equal(st.score, 250);

  // Repeat click on already found diff gives 0 points and does not touch misses/streak
  const streakBefore = st.streak;
  const missesBefore = st.misses;
  const rDup = recordFind(st, firstId);
  assert.equal(rDup.accepted, false);
  assert.equal(st.score, 250);
  assert.equal(st.streak, streakBefore);
  assert.equal(st.misses, missesBefore);

  // Dormant diff cannot be clicked before spread
  const dormantId = st.dormant[0].id;
  assert.equal(recordFind(st, dormantId).accepted, false);

  // Spread activates dormant diff and increases remaining count
  const remBefore = getRemainingActive(st).length;
  const spreadDiff = applySpread(st);
  assert.equal(spreadDiff.id, dormantId);
  assert.equal(spreadDiff.fromSpread, true);
  assert.equal(getRemainingActive(st).length, remBefore + 1);

  recordMiss(st);
  assert.equal(st.misses, 1);
  assert.equal(st.streak, 0);

  // Finding all remaining active diffs finishes puzzle
  for (const d of getRemainingActive(st)) {
    recordFind(st, d.id);
  }
  assert.equal(isPuzzleFinished(st), true);
  assert.equal(st.foundIds.length, 7);
});
