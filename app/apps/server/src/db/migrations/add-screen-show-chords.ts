import type { Database } from 'bun:sqlite'

/**
 * Adds `show_chords` to `screens`: whether the screen draws a song's chords
 * above its lyrics. Off by default; move-chords-to-screens switches it on
 * for the screens whose template showed chords. Before seed-screens, so the
 * seed can set it. Idempotent: safe to run on every boot.
 */
export function addScreenShowChords(db: Database): void {
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(screens)')
    .all()
  if (columns.some((col) => col.name === 'show_chords')) return
  // biome-ignore lint/suspicious/noConsole: migration logging
  console.log('[add-screen-show-chords:info] Adding "show_chords" to screens')
  db.run(
    'ALTER TABLE screens ADD COLUMN show_chords INTEGER NOT NULL DEFAULT 0',
  )
}
