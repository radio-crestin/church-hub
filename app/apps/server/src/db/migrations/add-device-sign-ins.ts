import type { Database } from 'bun:sqlite'

/** The sign-ins other devices keep (db/schema/device-sign-ins). Idempotent. */
export function addDeviceSignIns(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS device_sign_ins (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      link_id TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      last_used_at INTEGER
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_device_sign_ins_user ON device_sign_ins(user_id)',
  )
}
