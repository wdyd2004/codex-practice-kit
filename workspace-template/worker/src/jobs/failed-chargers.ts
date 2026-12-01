// 매일 아침 점검: 어제 실패가 많았던 충전기를 찾는다
// 실행: npm run failed-chargers
// TODO: 지금은 DB를 직접 열지 않고 결과를 찍기만 한다. 연속 실패 기준과 관리자 알림은 아직 없다
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';

const DB_PATH = process.env.DB_PATH ?? join(import.meta.dirname, '..', '..', '..', 'api', 'data', 'charge.db');
const db = new DatabaseSync(DB_PATH, { readOnly: true });

const rows = db.prepare(`
  SELECT charger_id, COUNT(*) AS fails
    FROM charge_logs
   WHERE status = 'FAIL' AND started_at >= datetime('now', '-1 day')
   GROUP BY charger_id
   ORDER BY fails DESC`).all();
console.table(rows);
