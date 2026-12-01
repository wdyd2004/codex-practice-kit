// 가상 전기차 충전 서비스 API
// 실행: npm start  →  http://localhost:4000
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { getDb } from './db.ts';
import { calcAmount, type ChargerType } from './billing/rate.ts';
import { cancelFee } from './billing/cancel.ts';
import { isValidPlate, normalizePlate } from './validation/plate.ts';

const PORT = Number(process.env.PORT ?? 4000);
const LOG_PATH = join(import.meta.dirname, '..', 'logs', 'payment.log');

type Handler = (req: IncomingMessage, params: Record<string, string>, body: any, url: URL) => unknown;
const routes: { method: string; pattern: RegExp; keys: string[]; handler: Handler }[] = [];

function route(method: string, path: string, handler: Handler) {
  const keys: string[] = [];
  const pattern = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, pattern, keys, handler });
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

function log(level: string, event: string, data: Record<string, unknown>) {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...data });
  appendFileSync(LOG_PATH, line + '\n');
}

const db = getDb();

// ── 상태 ─────────────────────────────────────────────
route('GET', '/api/health', () => {
  const t0 = performance.now();
  db.prepare('SELECT COUNT(*) AS n FROM reservations').get();
  const reservationMs = Math.round((performance.now() - t0) * 100) / 100;
  const t1 = performance.now();
  db.prepare('SELECT COUNT(*) AS n FROM charge_logs WHERE status = ?').get('OK');
  const paymentMs = Math.round((performance.now() - t1) * 100) / 100;
  return { status: 'ok', time: new Date().toISOString(), services: { reservation: { ms: reservationMs }, payment: { ms: paymentMs } } };
});

// ── 회원 ─────────────────────────────────────────────
const hash = (pw: string) => createHash('sha256').update(pw).digest('hex');

route('POST', '/api/users', (_req, _p, body) => {
  const { email, name, password } = body ?? {};
  if (!email || !name || !password) throw new HttpError(400, '이메일, 이름, 비밀번호를 모두 입력해 주세요');
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) throw new HttpError(409, '이미 가입된 이메일입니다');
  const r = db.prepare('INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)')
    .run(email, name, hash(password), new Date().toISOString());
  return { id: Number(r.lastInsertRowid), email, name };
});

route('POST', '/api/login', (_req, _p, body) => {
  const { email, password } = body ?? {};
  const user = db.prepare('SELECT id, email, name, password_hash FROM users WHERE email = ?').get(email) as any;
  if (!user || user.password_hash !== hash(password ?? '')) throw new HttpError(401, '이메일 또는 비밀번호가 맞지 않습니다');
  return { id: user.id, email: user.email, name: user.name, token: randomUUID() };
});

// ── 차량 ─────────────────────────────────────────────
route('POST', '/api/vehicles', (_req, _p, body) => {
  const { userId, plate, model } = body ?? {};
  if (!isValidPlate(plate ?? '')) throw new HttpError(400, '차량 번호 형식이 올바르지 않습니다');
  const r = db.prepare('INSERT INTO vehicles (user_id, plate, model) VALUES (?, ?, ?)').run(userId, normalizePlate(plate), model ?? '');
  return { id: Number(r.lastInsertRowid), userId, plate: normalizePlate(plate), model };
});

route('GET', '/api/vehicles', (_req, _p, _b, url) =>
  db.prepare('SELECT id, plate, model FROM vehicles WHERE user_id = ?').all(Number(url.searchParams.get('userId'))));

// ── 충전소 ───────────────────────────────────────────
route('GET', '/api/stations', (_req, _p, _b, url) => {
  const q = `%${url.searchParams.get('q') ?? ''}%`;
  return db.prepare(`
    SELECT s.id, s.name, s.address,
           SUM(CASE WHEN c.status = 'AVAILABLE' THEN 1 ELSE 0 END) AS available,
           COUNT(c.id) AS total
      FROM stations s LEFT JOIN chargers c ON c.station_id = s.id
     WHERE s.name LIKE ? OR s.address LIKE ?
     GROUP BY s.id ORDER BY s.name`).all(q, q);
});

route('GET', '/api/stations/:id', (_req, p) => {
  const station = db.prepare('SELECT id, name, address, open_hours FROM stations WHERE id = ?').get(Number(p.id));
  if (!station) throw new HttpError(404, '충전소를 찾을 수 없습니다');
  const chargers = db.prepare('SELECT id, type, kw, status FROM chargers WHERE station_id = ? ORDER BY id').all(Number(p.id));
  return { ...station, chargers };
});

// ── 예약 ─────────────────────────────────────────────
route('POST', '/api/reservations', (_req, _p, body) => {
  const { userId, chargerId, startAt, durationMin } = body ?? {};
  const charger = db.prepare('SELECT id, status FROM chargers WHERE id = ?').get(chargerId) as any;
  if (!charger) throw new HttpError(404, '충전기를 찾을 수 없습니다');
  if (charger.status !== 'AVAILABLE') throw new HttpError(409, '지금은 예약할 수 없는 충전기입니다');
  const start = new Date(startAt);
  const end = new Date(start.getTime() + (durationMin ?? 60) * 60_000);
  const r = db.prepare(`INSERT INTO reservations (user_id, charger_id, start_at, end_at, status, cancel_fee, created_at)
                        VALUES (?, ?, ?, ?, 'RESERVED', 0, ?)`)
    .run(userId, chargerId, start.toISOString(), end.toISOString(), new Date().toISOString());
  return { id: Number(r.lastInsertRowid), chargerId, startAt: start.toISOString(), endAt: end.toISOString(), status: 'RESERVED' };
});

route('GET', '/api/reservations', (_req, _p, _b, url) =>
  db.prepare(`SELECT r.id, r.charger_id AS chargerId, s.name AS station, r.start_at AS startAt, r.end_at AS endAt, r.status, r.cancel_fee AS cancelFee
                FROM reservations r JOIN chargers c ON c.id = r.charger_id JOIN stations s ON s.id = c.station_id
               WHERE r.user_id = ? ORDER BY r.start_at DESC`).all(Number(url.searchParams.get('userId'))));

route('DELETE', '/api/reservations/:id', (_req, p) => {
  const r = db.prepare('SELECT id, start_at, status FROM reservations WHERE id = ?').get(Number(p.id)) as any;
  if (!r) throw new HttpError(404, '예약을 찾을 수 없습니다');
  if (r.status !== 'RESERVED') throw new HttpError(409, '이미 취소되었거나 끝난 예약입니다');
  const fee = cancelFee(new Date(r.start_at), new Date());
  db.prepare(`UPDATE reservations SET status = 'CANCELLED', cancel_fee = ? WHERE id = ?`).run(fee, r.id);
  return { id: r.id, status: 'CANCELLED', cancelFee: fee };
});

// ── 결제 ─────────────────────────────────────────────
route('POST', '/api/payments', (_req, _p, body) => {
  const { reservationId, kwh } = body ?? {};
  const r = db.prepare(`SELECT r.id, r.user_id, r.charger_id, r.start_at, c.type
                          FROM reservations r JOIN chargers c ON c.id = r.charger_id WHERE r.id = ?`).get(reservationId) as any;
  if (!r) throw new HttpError(404, '예약을 찾을 수 없습니다');
  const startedAt = new Date(r.start_at);
  const { rateType, unitPrice, amount } = calcAmount(r.type as ChargerType, Number(kwh), startedAt);
  const endedAt = new Date(startedAt.getTime() + 40 * 60_000);
  const ins = db.prepare(`INSERT INTO charge_logs (charger_id, user_id, started_at, ended_at, kwh, amount, rate_type, status, error_code)
                          VALUES (?, ?, ?, ?, ?, ?, ?, 'OK', NULL)`)
    .run(r.charger_id, r.user_id, startedAt.toISOString(), endedAt.toISOString(), Number(kwh), amount, rateType);
  db.prepare(`UPDATE reservations SET status = 'DONE' WHERE id = ?`).run(r.id);
  log('INFO', 'payment.approved', { chargeId: Number(ins.lastInsertRowid), userId: r.user_id, chargerId: r.charger_id, startedAt: startedAt.toISOString(), chargerType: r.type, rateType, unitPrice, kwh: Number(kwh), amount });
  return { receiptNo: `R-${Number(ins.lastInsertRowid)}`, chargerId: r.charger_id, kwh: Number(kwh), rateType, unitPrice, amount };
});

// ── 충전 이력 ─────────────────────────────────────────
// TODO: from, to 쿼리로 기간을 거르는 기능은 아직 없다
route('GET', '/api/charges', (_req, _p, _b, url) =>
  db.prepare(`SELECT l.id, l.charger_id AS chargerId, s.name AS station, l.started_at AS startedAt, l.kwh, l.amount, l.rate_type AS rateType, l.status
                FROM charge_logs l JOIN chargers c ON c.id = l.charger_id JOIN stations s ON s.id = c.station_id
               WHERE l.user_id = ? ORDER BY l.started_at DESC LIMIT 50`).all(Number(url.searchParams.get('userId'))));

// ── 서버 ─────────────────────────────────────────────
async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks).toString();
  return raw ? JSON.parse(raw) : undefined;
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify(data));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,DELETE', 'access-control-allow-headers': 'content-type' });
    return res.end();
  }
  for (const r of routes) {
    const m = r.method === req.method && url.pathname.match(r.pattern);
    if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    try {
      const body = req.method === 'POST' ? await readBody(req) : undefined;
      return send(res, 200, await r.handler(req, params, body, url));
    } catch (e: any) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      log('ERROR', 'api.unhandled', { path: url.pathname, message: String(e?.message ?? e) });
      return send(res, 500, { error: '서버 오류가 발생했습니다' });
    }
  }
  send(res, 404, { error: 'Not Found' });
});

if (process.env.NODE_ENV !== 'test') {
  server.listen(PORT, () => console.log(`ev-api: http://localhost:${PORT}`));
}

export { server };
