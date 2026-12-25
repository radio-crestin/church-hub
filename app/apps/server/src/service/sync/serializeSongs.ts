import { listOtherVersions } from './join-edits/otherVersionsStore'
import type { RowFilter } from './rowFilter'
import type { LibrarySong } from './types'
import { getRawDatabase } from '../../db'
import { yieldToRequests } from '../../utils/requestPriority'

/** Songs read at a time (about 25 ms of work); requests get a turn between. */
const PAGE_SIZE = 1_000

interface SongRow {
  id: number
  uuid: string
  title: string
  category_uuid: string | null
  group_uuid: string | null
  source_filename: string | null
  author: string | null
  copyright: string | null
  ccli: string | null
  tempo: string | null
  time_signature: string | null
  theme: string | null
  alt_theme: string | null
  hymn_number: string | null
  key_line: string | null
  presentation_order: string | null
  alternate_titles: string | null
  background: string | null
  presentation_count: number
  last_presented_at: number | null
  last_manual_edit: number | null
  created_at: number
  updated_at: number
}

interface SlideRow {
  song_id: number
  content: string
  chords: string | null
  label: string | null
  notes: string | null
  style_overrides: string | null
  sort_order: number
}

/**
 * The songs `pick` selects, with their slides and tags, read a page at a
 * time: a first upload serializes a whole library (28,000 songs took
 * 0.7 s in one go, and /api/health waited that long), so the app's
 * requests run between pages.
 */
export async function serializeSongs(pick: RowFilter): Promise<LibrarySong[]> {
  const ids = getRawDatabase()
    .query<{ id: number }, string[]>(
      `SELECT id FROM songs WHERE uuid != '' AND ${pick.where('uuid')} ORDER BY id`,
    )
    .all(...pick.params('song'))
    .map((row) => row.id)
  const otherVersions = listOtherVersions('song')
  const songs: LibrarySong[] = []
  for (let i = 0; i < ids.length; i += PAGE_SIZE) {
    if (i > 0) await yieldToRequests()
    for (const song of readSongPage(ids.slice(i, i + PAGE_SIZE))) {
      songs.push({ ...song, otherVersions: otherVersions.get(song.uuid) ?? [] })
    }
  }
  return songs
}

/** The songs with these ids, their slides and tags. */
function readSongPage(ids: number[]): LibrarySong[] {
  const db = getRawDatabase()
  const page = JSON.stringify(ids)
  const songRows = db
    .query<SongRow, [string]>(
      `SELECT s.id, s.uuid, s.title, c.uuid AS category_uuid, g.uuid AS group_uuid,
              s.source_filename, s.author, s.copyright, s.ccli, s.tempo,
              s.time_signature, s.theme, s.alt_theme, s.hymn_number, s.key_line,
              s.presentation_order, s.alternate_titles, s.background,
              s.presentation_count, s.last_presented_at,
              s.last_manual_edit, s.created_at, s.updated_at
         FROM songs s
         LEFT JOIN song_categories c ON c.id = s.category_id
         LEFT JOIN song_groups g ON g.id = s.song_group_id
        WHERE s.id IN (SELECT value FROM json_each(?))
        ORDER BY s.id`,
    )
    .all(page)

  const slidesBySongId = new Map<number, LibrarySong['slides']>()
  for (const slide of db
    .query<SlideRow, [string]>(
      `SELECT song_id, content, chords, label, notes, style_overrides, sort_order
         FROM song_slides
        WHERE song_id IN (SELECT value FROM json_each(?))
        ORDER BY song_id, sort_order, id`,
    )
    .all(page)) {
    let list = slidesBySongId.get(slide.song_id)
    if (!list) {
      list = []
      slidesBySongId.set(slide.song_id, list)
    }
    list.push({
      content: slide.content,
      chords: slide.chords,
      label: slide.label,
      notes: slide.notes,
      styleOverrides: slide.style_overrides,
      sortOrder: slide.sort_order,
    })
  }

  const tagsBySongId = new Map<number, string[]>()
  for (const row of db
    .query<{ song_id: number; uuid: string }, [string]>(
      `SELECT a.song_id, t.uuid FROM song_tag_assignments a
         JOIN song_tags t ON t.id = a.tag_id
        WHERE a.song_id IN (SELECT value FROM json_each(?))
        ORDER BY t.uuid`,
    )
    .all(page)) {
    tagsBySongId.set(row.song_id, [
      ...(tagsBySongId.get(row.song_id) ?? []),
      row.uuid,
    ])
  }

  return songRows.map((row) => ({
    uuid: row.uuid,
    title: row.title,
    categoryUuid: row.category_uuid,
    groupUuid: row.group_uuid,
    sourceFilename: row.source_filename,
    author: row.author,
    copyright: row.copyright,
    ccli: row.ccli,
    tempo: row.tempo,
    timeSignature: row.time_signature,
    theme: row.theme,
    altTheme: row.alt_theme,
    hymnNumber: row.hymn_number,
    keyLine: row.key_line,
    presentationOrder: row.presentation_order,
    alternateTitles: row.alternate_titles,
    background: row.background,
    tagUuids: tagsBySongId.get(row.id) ?? [],
    presentationCount: row.presentation_count,
    lastPresentedAt: row.last_presented_at,
    lastManualEdit: row.last_manual_edit,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    slides: slidesBySongId.get(row.id) ?? [],
  }))
}
