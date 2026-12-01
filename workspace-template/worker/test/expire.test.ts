import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNoShow } from '../src/jobs/expire-reservations.ts';

const now = new Date('2026-12-02T05:00:00Z');

test('시작 30분이 지난 예약은 노쇼', () => {
  assert.equal(isNoShow({ id: 1, startAt: '2026-12-02T04:00:00Z', status: 'RESERVED' }, now), true);
});

test('아직 30분이 안 지났으면 노쇼 아님', () => {
  assert.equal(isNoShow({ id: 2, startAt: '2026-12-02T04:45:00Z', status: 'RESERVED' }, now), false);
});
