import { removeHtmlTags } from '@church-hub/song-formats'

import type { PublicProgram } from './types'
import { getRawDatabase } from '../../db'

interface ItemRow {
  scheduleId: number
  itemType: string
  songTitle: string | null
  reference: string | null
  slideContent: string | null
  childTitle: string | null
}

/** The first line of a slide's text, without its markup. */
function firstLine(html: string | null): string | null {
  const text = removeHtmlTags(
    (html ?? '').replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n'),
  )
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean)
  return text ? text.slice(0, 300) : null
}

/** What a visitor reads for an item: a song's title, a passage, a slide's first line. */
function itemTitle(row: ItemRow): string | null {
  if (row.itemType === 'song') return row.songTitle
  if (row.itemType === 'bible_passage') return row.reference
  if (row.itemType === 'schedule') return row.childTitle
  if (row.itemType === 'slide') return firstLine(row.slideContent)
  return null
}

/**
 * The chosen programs as the church's page shows them: their titles and
 * their items' titles, in order (media, MIDI and OBS details stay home).
 */
export function readPublicPrograms(programIds: number[]): PublicProgram[] {
  if (programIds.length === 0) return []
  const db = getRawDatabase()
  const list = JSON.stringify(programIds)
  const programs = db
    .query<{ id: number; title: string }, [string]>(
      `SELECT id, title FROM schedules
        WHERE is_queue = 0 AND id IN (SELECT value FROM json_each(?))
        ORDER BY updated_at DESC`,
    )
    .all(list)
  const items = db
    .query<ItemRow, [string]>(
      `SELECT i.schedule_id AS scheduleId, i.item_type AS itemType,
              s.title AS songTitle, i.bible_passage_reference AS reference,
              i.slide_content AS slideContent, c.title AS childTitle
         FROM schedule_items i
         LEFT JOIN songs s ON s.id = i.song_id
         LEFT JOIN schedules c ON c.id = i.child_schedule_id
        WHERE i.schedule_id IN (SELECT value FROM json_each(?))
        ORDER BY i.schedule_id, i.sort_order`,
    )
    .all(list)
  return programs.slice(0, 10).map((program) => ({
    title: program.title.slice(0, 200),
    date: null,
    items: items
      .filter((item) => item.scheduleId === program.id)
      .map(itemTitle)
      .filter((title): title is string => Boolean(title))
      .slice(0, 150)
      .map((title) => ({ title: title.slice(0, 300) })),
  }))
}
