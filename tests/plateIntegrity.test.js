import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyPlatePatches } from '../game/src/plateIntegrity.js';

test('verifyPlatePatches skips out-of-bounds patches and overlapping regions cleanly', () => {
  const manifest = {
    size: [1200, 800],
    diffs: [
      { id: 1, patch: { x: 10, y: 10 }, regionA: [10, 10, 50, 50], regionB: [10, 10, 50, 50] },
      { id: 2, patch: { x: 1180, y: 10 }, regionA: [1180, 10, 50, 50], regionB: [1180, 10, 50, 50] },
      { id: 3, patch: { x: 40, y: 40 }, regionA: [40, 40, 40, 40], regionB: [40, 40, 40, 40] },
      { id: 4, patch: { x: 300, y: 300 }, regionA: [300, 300, 50, 50], regionB: [300, 300, 50, 50] },
    ],
  };
  const patchMap = new Map([
    [1, { width: 50, height: 50 }],
    [2, { width: 50, height: 50 }], // out of bounds (1180+50 > 1200)
    [3, { width: 40, height: 40 }], // overlaps #1
    [4, { width: 50, height: 50 }],
  ]);

  const res = verifyPlatePatches(manifest, patchMap);
  assert.deepEqual(res.validDiffs.map((d) => d.id), [1, 4]);
  assert.equal(res.skipped.length, 2);
});
