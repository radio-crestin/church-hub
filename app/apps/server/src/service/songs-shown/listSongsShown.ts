import type { SongShown, SongsShownPage } from './types'
import { getRawDatabase } from '../../db'
import { removeDiacritics } from '../songs/search'

const PAGE_SIZE = 50

interface ListSongsShownOptions {
  /** Part of a title, with or without diacritics. */
  search?: string
  /** A page's `next`. */
  after?: string
}

interface Row {
  id: number
  songId: number | null
  title: string
  shownAt: number
}

/** Its title today; the one it was shown with once it has left the library. */
const ROWS = `
  SELECT shown.id, songs.id AS songId,
    COALESCE(songs.title, shown.title) AS title, shown.shown_at AS shownAt
  FROM songs_shown shown LEFT JOIN songs ON songs.uuid = shown.song_uuid`
const NEWEST_FIRST = 'ORDER BY shown.shown_at DESC, shown.id DESC'

/** A page of the songs shown on the screens, newest first. */
export function listSongsShown({
  search = '',
  after,
}: ListSongsShownOptions): SongsShownPage {
  const wanted = fold(search.trim())
  return wanted ? pageOfMatches(wanted, after) : pageOfAll(after)
}

function pageOfAll(after: string | undefined): SongsShownPage {
  const db = getRawDatabase()
  const cursor = readCursor(after)
  const rows = db
    .query<Row, [number, number, number]>(
      `${ROWS} WHERE (shown.shown_at, shown.id) < (?, ?) ${NEWEST_FIRST} LIMIT ?`,
    )
    .all(cursor.shownAt, cursor.id, PAGE_SIZE + 1)
  const total =
    db
      .query<{ total: number }, []>('SELECT COUNT(*) AS total FROM songs_shown')
      .get()?.total ?? 0
  return toPage(rows, total)
}

/**
 * SQLite can't fold diacritics, so the titles are matched here: a church's
 * year is about 2,000 rows, read in a few milliseconds.
 */
function pageOfMatches(
  wanted: string,
  after: string | undefined,
): SongsShownPage {
  const cursor = readCursor(after)
  const matches = getRawDatabase()
    .query<Row, []>(`${ROWS} ${NEWEST_FIRST}`)
    .all()
    .filter(({ title }) => fold(title).includes(wanted))
  const start = matches.findIndex(
    ({ shownAt, id }) =>
      shownAt < cursor.shownAt ||
      (shownAt === cursor.shownAt && id < cursor.id),
  )
  const rows = start < 0 ? [] : matches.slice(start, start + PAGE_SIZE + 1)
  return toPage(rows, matches.length)
}

/** `rows` holds one more than a page when another page follows. */
function toPage(rows: Row[], total: number): SongsShownPage {
  const shown = rows.slice(0, PAGE_SIZE)
  const last = shown.at(-1)
  return {
    items: shown.map(
      (row): SongShown => ({ ...row, shownAt: row.shownAt * 1000 }),
    ),
    total,
    next: last && rows.length > PAGE_SIZE ? `${last.shownAt}-${last.id}` : null,
  }
}

/** The entry a page starts after: ahead of the newest one without a cursor. */
function readCursor(after: string | undefined) {
  const [shownAt, id] = (after ?? '').split('-').map(Number)
  return shownAt && id
    ? { shownAt, id }
    : { shownAt: Number.MAX_SAFE_INTEGER, id: 0 }
}

const fold = (text: string) => removeDiacritics(text).toLowerCase()
