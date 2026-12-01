// 충전 요금 계산
// - 급속/완속 단가가 다르다
// - 심야 시간대(23:00 ~ 다음 날 07:00, 한국 시간)에는 심야 단가를 적용한다

export type ChargerType = '급속' | '완속';
export type RateType = 'DAY' | 'NIGHT';

export const UNIT_PRICE: Record<ChargerType, Record<RateType, number>> = {
  급속: { DAY: 324, NIGHT: 259 },
  완속: { DAY: 255, NIGHT: 204 },
};

/** 한국 시간 기준 시(0~23) */
export function kstHour(at: Date): number {
  return (at.getUTCHours() + 9) % 24;
}

export function rateType(startedAt: Date): RateType {
  const h = kstHour(startedAt);
  if (h >= 23) return 'NIGHT';
  return 'DAY';
}

export function calcAmount(chargerType: ChargerType, kwh: number, startedAt: Date) {
  const type = rateType(startedAt);
  const unit = UNIT_PRICE[chargerType][type];
  // 10원 단위 절사
  const amount = Math.floor((kwh * unit) / 10) * 10;
  return { rateType: type, unitPrice: unit, amount };
}
