import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidPlate } from '../src/validation/plate.ts';

test('일반 번호판', () => {
  assert.equal(isValidPlate('12가3456'), true);
  assert.equal(isValidPlate('12 가 3456'), true);
});

test('잘못된 형식', () => {
  assert.equal(isValidPlate('가123456'), false);
  assert.equal(isValidPlate('12가34'), false);
});
