// 샘플 DB에 SQL을 실행하고 결과를 표로 보여 준다
// 실행: npm run db -- "SELECT * FROM stations LIMIT 5"
import { DatabaseSync } from 'node:sqlite';
import { DB_PATH } from '../src/db.ts';

const sql = process.argv.slice(2).join(' ').trim();
if (!sql) {
  console.log('사용법: npm run db -- "SELECT ..."');
  console.log('테이블: stations, chargers, users, vehicles, reservations, charge_logs');
  process.exit(1);
}
const db = new DatabaseSync(DB_PATH, { readOnly: true });
const rows = db.prepare(sql).all();
console.table(rows);
console.log(`${rows.length}행`);
