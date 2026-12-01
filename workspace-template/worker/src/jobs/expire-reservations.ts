// 시작 시각이 30분 넘게 지났는데 충전을 시작하지 않은 예약을 자동 취소한다 (노쇼 처리)
// 실행: npm run expire -- <userId>
import { getJson, cancelReservation } from '../client.ts';

type Reservation = { id: number; startAt: string; status: string };

export function isNoShow(r: Reservation, now: Date): boolean {
  return r.status === 'RESERVED' && now.getTime() - new Date(r.startAt).getTime() > 30 * 60_000;
}

const userId = process.argv[2];
if (userId) {
  const rows = await getJson<Reservation[]>(`/api/reservations?userId=${userId}`);
  const targets = rows.filter((r) => isNoShow(r, new Date()));
  for (const r of targets) await cancelReservation(r.id);
  console.log(`노쇼 예약 ${targets.length}건 취소`);
}
