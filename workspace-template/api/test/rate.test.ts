import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcAmount, rateType } from '../src/billing/rate.ts';

// 한국 시간(KST)으로 시각을 만든다
const kst = (hh: number, mm = 0) => new Date(Date.UTC(2026, 11, 2, hh - 9, mm));

test('낮 시간에는 DAY 단가', () => {
  assert.equal(rateType(kst(14)), 'DAY');
});

test('밤 11시 이후에는 NIGHT 단가', () => {
  assert.equal(rateType(kst(23, 30)), 'NIGHT');
});

test('급속 30kWh 낮 충전 금액', () => {
  assert.deepEqual(calcAmount('급속', 30, kst(14)), { rateType: 'DAY', unitPrice: 324, amount: 9720 });
});

test('10원 단위 절사', () => {
  assert.equal(calcAmount('완속', 10.3, kst(10)).amount, 2620);
});
