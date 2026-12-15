import test from 'node:test';
import assert from 'node:assert/strict';
import { pointerToImageCoords, hitDifference, isClickOnFound } from '../game/src/hitTest.js';

const diffs = [
  { id: 1, type: 'remove', regionA: [100, 100, 50, 40], regionB: [100, 100, 50, 40] },
  { id: 3, type: 'move', regionA: [200, 300, 40, 40], regionB: [400, 350, 40, 40] },
];

test('hitDifference works on both panels, edges with 10px pad, moved objects, and zoomed coords', () => {
  assert.equal(hitDifference('A', 120, 120, diffs)?.id, 1);
  assert.equal(hitDifference('B', 92, 120, diffs)?.id, 1); // within 10px padding
  assert.equal(hitDifference('B', 85, 120, diffs), null);

  // Moved object: both regionA and regionB valid on either panel
  assert.equal(hitDifference('A', 215, 315, diffs)?.id, 3);
  assert.equal(hitDifference('B', 420, 370, diffs)?.id, 3);
  assert.equal(hitDifference('A', 420, 370, diffs)?.id, 3);

  // Zoom 2x centered around pan (300, 200) -> visible [300..900, 200..600]
  const pt = pointerToImageCoords(120, 170, 600, 400, { zoom: 2, panX: 300, panY: 200 });
  assert.deepEqual(pt, { x: 420, y: 370 });
  assert.equal(hitDifference('B', pt.x, pt.y, diffs)?.id, 3);

  // Clicking an already-found diff on either panel is detected so no miss is recorded
  const found = new Set([1, 3]);
  assert.equal(hitDifference('A', 120, 120, diffs, found), null);
  assert.equal(isClickOnFound('A', 120, 120, diffs, found), true);
  assert.equal(isClickOnFound('B', 120, 120, diffs, found), true);
  assert.equal(isClickOnFound('A', 215, 315, diffs, found), true);
  assert.equal(isClickOnFound('B', 420, 370, diffs, found), true);
  assert.equal(isClickOnFound('A', 10, 10, diffs, found), false);
});
