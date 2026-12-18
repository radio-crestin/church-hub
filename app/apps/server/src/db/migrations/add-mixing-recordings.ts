import type { Database } from 'bun:sqlite'

/** Adds the multitrack recordings' tables; see db/schema/mixing-recordings.ts. Idempotent. */
export function addMixingRecordings(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_recordings (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL,
      device TEXT NOT NULL,
      room TEXT,
      sample_rate INTEGER NOT NULL,
      bit_depth INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      audio_interface TEXT NOT NULL,
      audio_device_id TEXT,
      tracks TEXT NOT NULL,
      missing TEXT,
      routing TEXT NOT NULL,
      channel_names TEXT NOT NULL,
      imported TEXT,
      error TEXT,
      started_at INTEGER,
      paused_at INTEGER,
      paused_ms INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_recordings_created ON mixing_recordings (created_at)',
  )
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_recording_notes (
      id TEXT PRIMARY KEY,
      recording_id TEXT NOT NULL,
      text TEXT NOT NULL,
      track INTEGER,
      at_ms INTEGER,
      by TEXT NOT NULL,
      agent_name TEXT,
      paused_for_ms INTEGER,
      created_at INTEGER NOT NULL,
      edited_at INTEGER
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_recording_notes_rec ON mixing_recording_notes (recording_id)',
  )
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_recording_analyses (
      recording_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (recording_id, key)
    )
  `)
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_recording_timeline (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recording_id TEXT NOT NULL,
      at_ms INTEGER NOT NULL,
      kind TEXT NOT NULL,
      data TEXT NOT NULL
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_recording_timeline_rec ON mixing_recording_timeline (recording_id, at_ms)',
  )
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_routing_restores (
      console_id TEXT NOT NULL,
      owner TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      label TEXT NOT NULL,
      before TEXT NOT NULL,
      recording_id TEXT,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (console_id, owner, owner_id)
    )
  `)
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_recording_prefs (
      console_id TEXT PRIMARY KEY,
      prefs TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
}
