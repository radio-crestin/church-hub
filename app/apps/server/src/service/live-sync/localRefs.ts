import type { SlideRef, VerseRef } from './types'
import { getRawDatabase } from '../../db'

/**
 * The lookups between this device's own row ids and the names every device
 * of the church shares (sync uuids, Bible abbreviations and book codes,
 * topic keys). Each answers null when this device doesn't have the row.
 */

function one<T>(sql: string, ...params: (string | number)[]): T | null {
  return getRawDatabase()
    .query<T, (string | number)[]>(sql)
    .get(...params)
}

export function songUuidOf(id: number): string | null {
  return (
    one<{ uuid: string }>('SELECT uuid FROM songs WHERE id = ?', id)?.uuid ||
    null
  )
}

export function songIdOf(uuid: string): number | null {
  return (
    one<{ id: number }>('SELECT id FROM songs WHERE uuid = ?', uuid)?.id ?? null
  )
}

/** A synced presentation's uuid; the control room's queue is never synced. */
export function scheduleUuidOf(id: number): string | null {
  return (
    one<{ uuid: string }>(
      'SELECT uuid FROM schedules WHERE id = ? AND is_queue = 0',
      id,
    )?.uuid || null
  )
}

export function scheduleIdOf(uuid: string): number | null {
  return (
    one<{ id: number }>('SELECT id FROM schedules WHERE uuid = ?', uuid)?.id ??
    null
  )
}

export function slideRefOf(slideId: number): SlideRef | null {
  const row = one<{ songUuid: string; sortOrder: number }>(
    `SELECT s.uuid AS songUuid, sl.sort_order AS sortOrder
       FROM song_slides sl JOIN songs s ON s.id = sl.song_id
      WHERE sl.id = ?`,
    slideId,
  )
  return row?.songUuid ? row : null
}

export function slideIdOf(ref: SlideRef): number | null {
  return (
    one<{ id: number }>(
      `SELECT sl.id FROM song_slides sl JOIN songs s ON s.id = sl.song_id
        WHERE s.uuid = ? AND sl.sort_order = ?`,
      ref.songUuid,
      ref.sortOrder,
    )?.id ?? null
  )
}

export function verseRefOf(verseId: number): VerseRef | null {
  return one<VerseRef>(
    `SELECT t.abbreviation AS translation, b.book_code AS book,
            v.chapter AS chapter, v.verse AS verse
       FROM bible_verses v
       JOIN bible_books b ON b.id = v.book_id
       JOIN bible_translations t ON t.id = v.translation_id
      WHERE v.id = ?`,
    verseId,
  )
}

export function translationIdOf(abbreviation: string): number | null {
  return (
    one<{ id: number }>(
      'SELECT id FROM bible_translations WHERE abbreviation = ?',
      abbreviation,
    )?.id ?? null
  )
}

export function translationAbbreviationOf(id: number): string | null {
  return (
    one<{ abbreviation: string }>(
      'SELECT abbreviation FROM bible_translations WHERE id = ?',
      id,
    )?.abbreviation ?? null
  )
}

export function bookIdOf(
  translationId: number,
  bookCode: string,
): number | null {
  return (
    one<{ id: number }>(
      'SELECT id FROM bible_books WHERE translation_id = ? AND book_code = ?',
      translationId,
      bookCode,
    )?.id ?? null
  )
}

export function verseIdOf(ref: VerseRef): number | null {
  return (
    one<{ id: number }>(
      `SELECT v.id FROM bible_verses v
         JOIN bible_books b ON b.id = v.book_id
         JOIN bible_translations t ON t.id = v.translation_id
        WHERE t.abbreviation = ? AND b.book_code = ? AND v.chapter = ? AND v.verse = ?`,
      ref.translation,
      ref.book,
      ref.chapter,
      ref.verse,
    )?.id ?? null
  )
}

export function topicKeyOf(id: number): string | null {
  return (
    one<{ key: string }>('SELECT key FROM bible_topics WHERE id = ?', id)
      ?.key ?? null
  )
}

export function topicIdOf(key: string): number | null {
  return (
    one<{ id: number }>('SELECT id FROM bible_topics WHERE key = ?', key)?.id ??
    null
  )
}
