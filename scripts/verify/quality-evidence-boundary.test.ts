import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyImageGeometry } from '../evaluate_fixtures';

test('dimensions prove ratio conformity, not letterbox pixel presence', () => {
  const result = verifyImageGeometry('valid', 600, 400, 1.5);
  assert.equal(result.aspectRatioConformity, true);
  assert.equal(result.letterboxDetected, null);
  const mismatch = verifyImageGeometry('mismatch', 600, 400, 1);
  assert.equal(mismatch.aspectRatioConformity, false);
  assert.equal(mismatch.letterboxDetected, null);
});

test('geometry rejects missing, zero and nonfinite evidence', () => {
  for (const args of [[0, 400, 1], [600, 0, 1], [NaN, 400, 1], [600, 400, Infinity]]) {
    assert.throws(() => verifyImageGeometry('invalid', ...args as [number, number, number]), /finite and positive/);
  }
});
