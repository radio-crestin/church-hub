import { idByUuid } from './idByUuid'
import { insertSongSlides } from './insertSongSlides'
import { getRawDatabase } from '../../../db'
import { setOtherVersions } from '../join-edits/otherVersionsStore'
import type { LibrarySong } from '../types'

/** Writes a synced song whole (its slides, tags and kept versions); its id here. */
export function upsertLibrarySong(song: LibrarySong): number | null {
  const db = getRawDatabase()
  const categoryId = song.categoryUuid
    ? idByUuid('song_categories', song.categoryUuid)
    : null
  const groupId = song.groupUuid
    ? idByUuid('song_groups', song.groupUuid)
    : null

  db.query(
    `INSERT INTO songs (
       uuid, title, category_id, song_group_id, source_filename, author,
       copyright, ccli, tempo, time_signature, theme, alt_theme, hymn_number,
       key_line, presentation_order, alternate_titles, presentation_count,
       last_presented_at, last_manual_edit, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (uuid) DO UPDATE SET
       title = excluded.title, category_id = excluded.category_id,
       song_group_id = excluded.song_group_id,
       source_filename = excluded.source_filename, author = excluded.author,
       copyright = excluded.copyright, ccli = excluded.ccli,
       tempo = excluded.tempo, time_signature = excluded.time_signature,
       theme = excluded.theme, alt_theme = excluded.alt_theme,
       hymn_number = excluded.hymn_number, key_line = excluded.key_line,
       presentation_order = excluded.presentation_order,
       alternate_titles = excluded.alternate_titles,
       presentation_count = excluded.presentation_count,
       last_presented_at = excluded.last_presented_at,
       last_manual_edit = excluded.last_manual_edit,
       updated_at = excluded.updated_at`,
  ).run(
    song.uuid,
    song.title,
    categoryId,
    groupId,
    song.sourceFilename,
    song.author,
    song.copyright,
    song.ccli,
    song.tempo,
    song.timeSignature,
    song.theme,
    song.altTheme,
    song.hymnNumber,
    song.keyLine,
    song.presentationOrder,
    song.alternateTitles ?? null,
    song.presentationCount,
    song.lastPresentedAt,
    song.lastManualEdit,
    song.createdAt,
    song.updatedAt,
  )

  const songId = idByUuid('songs', song.uuid)
  if (songId === null) return null
  if (song.background !== undefined) {
    db.query('UPDATE songs SET background = ? WHERE id = ?').run(
      song.background,
      songId,
    )
  }

  // Its tags, by uuid (tags are applied before songs); a library written
  // before songs carried them leaves them as they are.
  if (song.tagUuids) {
    db.query('DELETE FROM song_tag_assignments WHERE song_id = ?').run(songId)
    const assign = db.query(
      `INSERT OR IGNORE INTO song_tag_assignments (song_id, tag_id)
       SELECT ?, id FROM song_tags WHERE uuid = ?`,
    )
    for (const tagUuid of song.tagUuids) assign.run(songId, tagUuid)
  }

  // Slides are replaced wholesale — the aggregate's newer version won.
  db.query('DELETE FROM song_slides WHERE song_id = ?').run(songId)
  insertSongSlides(songId, song)
  if (song.otherVersions) {
    setOtherVersions('song', song.uuid, song.otherVersions)
  }
  return songId
}
