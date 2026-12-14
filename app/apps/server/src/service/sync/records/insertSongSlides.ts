import { getRawDatabase } from '../../../db'
import type { LibrarySong } from '../types'

/**
 * Slides per INSERT: 9 parameters each, 900 in all, under any SQLite's
 * limit on bound parameters (999 in older builds, 32,766 in sqlite-wasm).
 */
const ROWS_PER_INSERT = 100

const insertSql = (rows: number) =>
  `INSERT INTO song_slides (song_id, content, chords, label, notes, style_overrides, sort_order, created_at, updated_at)
   VALUES ${Array.from({ length: rows }, () => '(?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`

/**
 * Inserts a synced song's slides, a hundred rows a statement: a first sync
 * inserts ~150,000, and one statement per slide cost a sixth of its upserts.
 */
export function insertSongSlides(songId: number, song: LibrarySong): void {
  const db = getRawDatabase()
  for (let at = 0; at < song.slides.length; at += ROWS_PER_INSERT) {
    const rows = song.slides.slice(at, at + ROWS_PER_INSERT)
    db.query(insertSql(rows.length)).run(
      ...rows.flatMap((slide) => [
        songId,
        slide.content,
        slide.chords,
        slide.label,
        slide.notes,
        slide.styleOverrides ?? null,
        slide.sortOrder,
        song.updatedAt,
        song.updatedAt,
      ]),
    )
  }
}
