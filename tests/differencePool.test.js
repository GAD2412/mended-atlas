import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, drawActiveDifferences } from '../game/src/differencePool.js';

test('mulberry32 produces identical sequence for identical seed', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});

test('drawActiveDifferences draws deterministic counts without mutating input pool', () => {
  const pool = Array.from({ length: 10 }, (_, i) => ({ id: i + 1 }));
  const first = drawActiveDifferences(pool, 12345, 6);
  const second = drawActiveDifferences(pool, 12345, 6);
  const third = drawActiveDifferences(pool, 99999, 6);

  assert.equal(first.active.length, 6);
  assert.equal(first.dormant.length, 4);
  assert.deepEqual(first.active, second.active);
  assert.deepEqual(first.dormant, second.dormant);
  assert.notDeepEqual(first.active.map((d) => d.id), third.active.map((d) => d.id));
  assert.equal(pool.length, 10);
});
