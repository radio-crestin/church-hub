import type { Database } from 'bun:sqlite'

/**
 * The S3 bucket each livestream's HLS, subtitles and events go to, and
 * whether they go at all. Its own table, never app_settings, so no settings
 * endpoint or fixture dump can ever return the secret key. Idempotent.
 */
export function addLivestreamHls(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS livestream_hls_storage (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      is_enabled INTEGER NOT NULL DEFAULT 0,
      endpoint TEXT NOT NULL,
      region TEXT,
      bucket TEXT NOT NULL,
      path_prefix TEXT NOT NULL DEFAULT '',
      access_key_id TEXT NOT NULL,
      secret_access_key TEXT NOT NULL,
      public_base_url TEXT NOT NULL,
      last_hls_url TEXT,
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    )
  `)
}
