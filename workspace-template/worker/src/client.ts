// API 서버 호출
const API = process.env.API_URL ?? 'http://localhost:4000';

export async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return res.json() as Promise<T>;
}

export async function cancelReservation(id: number) {
  const res = await fetch(`${API}/api/reservations/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`예약 ${id} 취소 실패: ${res.status}`);
  return res.json();
}
