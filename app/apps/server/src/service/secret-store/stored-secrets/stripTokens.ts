import { renewSystemToken, renewUserToken } from './renewToken'
import type { Database } from 'bun:sqlite'

/**
 * Marks a token taken out of a backup copy (stripSecrets). The marker is
 * unique per row, as the hash columns require, and never a SHA-256, so it
 * matches no sign-in.
 */
const STRIPPED = 'stripped:'
const marker = (rowid: number) => `${STRIPPED}${rowid}`

export function stripUserToken(db: Database, rowid: number): void {
  db.run("UPDATE users SET token = '', token_hash = ? WHERE rowid = ?", [
    marker(rowid),
    rowid,
  ])
}

export function stripSystemToken(db: Database, rowid: number): void {
  db.run(
    'UPDATE app_sessions SET session_token = ?, session_token_hash = ? WHERE rowid = ?',
    [marker(rowid), marker(rowid), rowid],
  )
}

const hasTable = (db: Database, table: string) =>
  db.query('SELECT 1 FROM pragma_table_info(?)').get(table) !== null

/**
 * After restoring a backup made without its tokens: every user, and the
 * system token, gets a new one (sealed here).
 */
export function renewStrippedTokens(db: Database): void {
  if (hasTable(db, 'users')) {
    const rows = db
      .query<{ id: number }, [string]>(
        'SELECT rowid AS id FROM users WHERE token_hash LIKE ?',
      )
      .all(`${STRIPPED}%`)
    for (const { id } of rows) renewUserToken(db, id)
  }
  if (hasTable(db, 'app_sessions')) {
    const rows = db
      .query<{ id: number; name: string }, [string]>(
        'SELECT rowid AS id, name FROM app_sessions WHERE session_token_hash LIKE ?',
      )
      .all(`${STRIPPED}%`)
    for (const { id, name } of rows) renewSystemToken(db, id, name)
  }
}
