import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

/** Holds reminder times, the devices to send them to, and this server's own keys. No journals and no accounts. */
export function openDb(path: string) {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS devices (
      endpoint TEXT PRIMARY KEY, keys TEXT NOT NULL, owner TEXT, time TEXT NOT NULL, tz TEXT NOT NULL, last_sent TEXT
    );
    CREATE TABLE IF NOT EXISTS config (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `)
  return db
}
export type Db = DatabaseSync

/** A value made once and then kept. */
export function keep(db: Db, key: string, make: () => string) {
  db.prepare('INSERT OR IGNORE INTO config (key, value) VALUES (?, ?)').run(key, (db.prepare('SELECT value FROM config WHERE key = ?').get(key) as { value: string } | undefined)?.value ?? make())
  return (db.prepare('SELECT value FROM config WHERE key = ?').get(key) as { value: string }).value
}
export const serverSecret = (db: Db) => Buffer.from(keep(db, 'secret', () => randomBytes(32).toString('hex')), 'hex')
