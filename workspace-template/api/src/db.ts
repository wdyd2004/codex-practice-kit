import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';

export const DB_PATH = join(import.meta.dirname, '..', 'data', 'charge.db');

let db: DatabaseSync | undefined;

export function getDb(): DatabaseSync {
  if (!db) db = new DatabaseSync(DB_PATH);
  return db;
}
