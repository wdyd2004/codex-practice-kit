// 샘플 DB와 결제 로그를 만든다 (실행할 때마다 처음부터 다시 만든다)
// 실행: npm run seed
import { DatabaseSync } from 'node:sqlite';
import { rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { DB_PATH } from '../src/db.ts';
import { calcAmount, type ChargerType } from '../src/billing/rate.ts';

const LOG_DIR = join(import.meta.dirname, '..', 'logs');
mkdirSync(join(import.meta.dirname, '..', 'data'), { recursive: true });
mkdirSync(LOG_DIR, { recursive: true });
rmSync(DB_PATH, { force: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
CREATE TABLE stations (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, address TEXT NOT NULL, open_hours TEXT NOT NULL
);
CREATE TABLE chargers (
  id TEXT PRIMARY KEY,            -- 예: C-0412
  station_id INTEGER NOT NULL REFERENCES stations(id),
  type TEXT NOT NULL,             -- 급속 | 완속
  kw INTEGER NOT NULL,
  status TEXT NOT NULL            -- AVAILABLE | CHARGING | FAULT
);
CREATE TABLE users (
  id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE vehicles (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), plate TEXT NOT NULL, model TEXT
);
CREATE TABLE reservations (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, charger_id TEXT NOT NULL,
  start_at TEXT NOT NULL, end_at TEXT NOT NULL,
  status TEXT NOT NULL,           -- RESERVED | CANCELLED | DONE
  cancel_fee INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE charge_logs (
  id INTEGER PRIMARY KEY, charger_id TEXT NOT NULL, user_id INTEGER NOT NULL,
  started_at TEXT NOT NULL, ended_at TEXT,
  kwh REAL NOT NULL DEFAULT 0, amount INTEGER NOT NULL DEFAULT 0, rate_type TEXT,
  status TEXT NOT NULL,           -- OK | FAIL
  error_code TEXT                 -- E-COMM | E-AUTH | E-OVERTEMP | E-PG-TIMEOUT
);
CREATE INDEX idx_logs_charger ON charge_logs(charger_id, started_at);
`);

// 같은 데이터가 나오도록 고정 시드 난수
let seed = 20261202;
const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];

const stations = [
  ['판교 테크노밸리', '경기 성남시 분당구 판교역로 235'],
  ['강남역 1번 출구', '서울 강남구 강남대로 396'],
  ['송도 센트럴파크', '인천 연수구 컨벤시아대로 160'],
  ['여의도 IFC', '서울 영등포구 국제금융로 10'],
  ['잠실 롯데월드몰', '서울 송파구 올림픽로 300'],
  ['수원 광교 호수공원', '경기 수원시 영통구 광교호수로 57'],
  ['성수 아크로포레스트', '서울 성동구 왕십리로 83-21'],
  ['부산 센텀시티', '부산 해운대구 센텀남대로 35'],
  ['대전 둔산', '대전 서구 둔산로 100'],
  ['제주 공항', '제주 제주시 공항로 2'],
  ['일산 킨텍스', '경기 고양시 일산서구 킨텍스로 217-60'],
  ['분당 서현역', '경기 성남시 분당구 서현로 170'],
];
const insStation = db.prepare('INSERT INTO stations (id, name, address, open_hours) VALUES (?, ?, ?, ?)');
stations.forEach(([n, a], i) => insStation.run(i + 1, n, a, i % 4 === 3 ? '06:00~24:00' : '24시간'));

// 충전기: 충전소마다 3~4기. 슬라이드에 나오는 세 대는 번호를 고정한다
const fixed: Record<number, string[]> = { 1: ['C-0412'], 2: ['C-1188'], 3: ['C-0907'] };
const chargers: { id: string; station: number; type: ChargerType }[] = [];
const used = new Set<string>();
const insCharger = db.prepare('INSERT INTO chargers (id, station_id, type, kw, status) VALUES (?, ?, ?, ?, ?)');
for (let s = 1; s <= stations.length; s++) {
  const n = 3 + (s % 2);
  const ids = [...(fixed[s] ?? [])];
  while (ids.length < n) {
    const id = 'C-' + String(Math.floor(rand() * 9000) + 1000).padStart(4, '0');
    if (!used.has(id) && !Object.values(fixed).flat().includes(id)) ids.push(id);
  }
  ids.forEach((id, k) => {
    used.add(id);
    const type: ChargerType = k < 2 ? '급속' : '완속';
    const status = id === 'C-1188' ? 'FAULT' : rand() < 0.2 ? 'CHARGING' : 'AVAILABLE';
    insCharger.run(id, s, type, type === '급속' ? pick([100, 200]) : 7, status);
    chargers.push({ id, station: s, type });
  });
}

// 회원 30명 (샘플 계정 비밀번호는 모두 test1234)
const names = ['김하늘', '이도윤', '박서준', '최지우', '정하준', '강민서', '조은우', '윤서연', '장시우', '임지호',
  '한예린', '오지안', '서도현', '신유나', '권태윤', '황수아', '안준우', '송다인', '전민재', '홍채원',
  '유건우', '고하린', '문시윤', '양지민', '손우진', '배소율', '백도하', '허윤슬', '남주원', '심라온'];
const pwHash = createHash('sha256').update('test1234').digest('hex');
const insUser = db.prepare('INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)');
const insVehicle = db.prepare('INSERT INTO vehicles (user_id, plate, model) VALUES (?, ?, ?)');
const hangul = ['가', '나', '다', '라', '마', '거', '너', '더', '러', '머', '고', '노', '도', '로', '모'];
names.forEach((n, i) => {
  insUser.run(i + 1, `user${String(i + 1).padStart(2, '0')}@example.com`, n, pwHash, '2026-03-01T00:00:00.000Z');
  insVehicle.run(i + 1, `${Math.floor(rand() * 90) + 10}${pick(hangul)}${Math.floor(rand() * 9000) + 1000}`, pick(['아이오닉 5', 'EV6', '모델 Y', '코나 일렉트릭', 'EV3', '아이오닉 6']));
});

// 충전 기록: 오늘 기준 지난 28일
const DAY = 86_400_000;
const today = new Date(); today.setUTCHours(15, 0, 0, 0); // KST 자정
const failRate: Record<string, number> = { 'C-0412': 0.28, 'C-1188': 0.22, 'C-0907': 0.17 };
const errors = ['E-COMM', 'E-COMM', 'E-AUTH', 'E-OVERTEMP', 'E-PG-TIMEOUT'];
const insLog = db.prepare(`INSERT INTO charge_logs (charger_id, user_id, started_at, ended_at, kwh, amount, rate_type, status, error_code)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const logLines: { ts: number; line: string }[] = [];
const pushLog = (ts: number, level: string, event: string, data: Record<string, unknown>) =>
  logLines.push({ ts, line: JSON.stringify({ ts: new Date(ts).toISOString(), level, event, ...data }) });

for (let d = 28; d >= 1; d--) {
  const dayStart = today.getTime() - d * DAY;
  for (const c of chargers) {
    const sessions = 2 + Math.floor(rand() * 6);
    for (let k = 0; k < sessions; k++) {
      const start = dayStart + Math.floor(rand() * DAY);
      const user = 1 + Math.floor(rand() * names.length);
      let fail = rand() < (failRate[c.id] ?? 0.03);
      // C-1188은 어제부터 연속으로 실패한다
      if (c.id === 'C-1188' && d === 1) fail = true;
      if (fail) {
        const code = c.id === 'C-1188' && d === 1 ? 'E-COMM' : pick(errors);
        insLog.run(c.id, user, new Date(start).toISOString(), null, 0, 0, null, 'FAIL', code);
        pushLog(start + 20_000, code === 'E-PG-TIMEOUT' ? 'ERROR' : 'WARN', 'charge.failed', { chargerId: c.id, userId: user, errorCode: code });
        continue;
      }
      const kwh = Math.round((c.type === '급속' ? 15 + rand() * 45 : 5 + rand() * 20) * 10) / 10;
      const minutes = c.type === '급속' ? 20 + Math.floor(rand() * 40) : 120 + Math.floor(rand() * 240);
      const { rateType, unitPrice, amount } = calcAmount(c.type, kwh, new Date(start));
      insLog.run(c.id, user, new Date(start).toISOString(), new Date(start + minutes * 60_000).toISOString(), kwh, amount, rateType, 'OK', null);
      if (d <= 7) pushLog(start + minutes * 60_000, 'INFO', 'payment.approved', { chargerId: c.id, userId: user, startedAt: new Date(start).toISOString(), chargerType: c.type, rateType, unitPrice, kwh, amount });
    }
  }
}

// CS #1027에 나오는 충전 기록 (3일 전 새벽 1시 12분, 강남역 급속 충전기)
{
  const start = today.getTime() - 3 * DAY + (1 * 60 + 12) * 60_000;
  const gangnamFast = chargers.find((c) => c.station === 2 && c.type === '급속' && c.id !== 'C-1188')!;
  const { rateType, unitPrice, amount } = calcAmount('급속', 32.4, new Date(start));
  insLog.run(gangnamFast.id, 1, new Date(start).toISOString(), new Date(start + 31 * 60_000).toISOString(), 32.4, amount, rateType, 'OK', null);
  pushLog(start + 31 * 60_000, 'INFO', 'payment.approved', { chargerId: gangnamFast.id, userId: 1, startedAt: new Date(start).toISOString(), chargerType: '급속', rateType, unitPrice, kwh: 32.4, amount });
}

// 예약 몇 건
const insRes = db.prepare(`INSERT INTO reservations (user_id, charger_id, start_at, end_at, status, cancel_fee, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)`);
for (let i = 0; i < 40; i++) {
  const c = pick(chargers);
  const start = today.getTime() + Math.floor((rand() * 6 - 3) * DAY);
  const status = start < Date.now() ? pick(['DONE', 'DONE', 'CANCELLED']) : 'RESERVED';
  insRes.run(1 + Math.floor(rand() * names.length), c.id, new Date(start).toISOString(), new Date(start + 3_600_000).toISOString(), status, new Date(start - DAY).toISOString());
}

logLines.sort((a, b) => a.ts - b.ts);
writeFileSync(join(LOG_DIR, 'payment.log'), logLines.map((l) => l.line).join('\n') + '\n');

const count = (sql: string) => (db.prepare(sql).get() as any).n;
console.log(`충전소 ${count('SELECT COUNT(*) n FROM stations')}곳 · 충전기 ${count('SELECT COUNT(*) n FROM chargers')}대 · 회원 ${count('SELECT COUNT(*) n FROM users')}명 · 충전 기록 ${count('SELECT COUNT(*) n FROM charge_logs')}건 · 로그 ${logLines.length}줄`);
