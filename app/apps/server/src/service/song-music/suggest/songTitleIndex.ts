import { eq } from 'drizzle-orm'

import { comparableTitle } from './readFileName'
import { getDatabase } from '../../../db'
import { songCategories, songs } from '../../../db/schema'
import { resolveSongTitleParts } from '../../songs/resolveSongTitleParts'

export interface IndexedSong {
  id: number
  title: string
  /** The title without its number, ready to compare. */
  comparable: string
  presentationCount: number
}

export interface Songbook {
  name: string
  initials: string | null
  songsByNumber: Map<number, IndexedSong>
}

export interface SongTitleIndex {
  songbooks: Songbook[]
  /** The songs whose titles are the most like one, best first. */
  findByTitle: (title: string) => { song: IndexedSong; likeness: number }[]
}

/** The three-letter pieces of a title. */
function piecesOf(title: string): Set<string> {
  const padded = ` ${title} `
  return new Set(
    Array.from({ length: padded.length - 2 }, (_, i) => padded.slice(i, i + 3)),
  )
}

/** Below this, two titles are not the same song. */
export const LEAST_LIKENESS = 0.6
/** A name that is a title's beginning is that title cut short. */
const CUT_SHORT_LIKENESS = 0.9
const LEAST_CUT_LETTERS = 9
const MAX_FOUND = 5

/** How alike two comparable titles are, 0 to 1. */
export function titleLikeness(a: string, b: string): number {
  const [inA, inB] = [piecesOf(a), piecesOf(b)]
  let shared = 0
  for (const piece of inA) if (inB.has(piece)) shared++
  return withCutShort(a, b, (2 * shared) / (inA.size + inB.size))
}

function withCutShort(name: string, title: string, likeness: number): number {
  const isCut = name.length >= LEAST_CUT_LETTERS && title.startsWith(name)
  return isCut ? Math.max(likeness, CUT_SHORT_LIKENESS) : likeness
}

/** Every song's number and title, ready to be looked up by either. */
export function buildSongTitleIndex(): SongTitleIndex {
  const rows = getDatabase()
    .select({
      id: songs.id,
      title: songs.title,
      hymnNumber: songs.hymnNumber,
      sourceFilename: songs.sourceFilename,
      presentationCount: songs.presentationCount,
      categoryId: songs.categoryId,
      categoryName: songCategories.name,
    })
    .from(songs)
    .leftJoin(songCategories, eq(songCategories.id, songs.categoryId))
    .all()

  const songbooks = new Map<number, Songbook>()
  const indexed: IndexedSong[] = []
  const songsWith = new Map<string, number[]>()
  const pieceCounts: number[] = []
  for (const row of rows) {
    const parts = resolveSongTitleParts(row)
    const song: IndexedSong = {
      id: row.id,
      title: row.title,
      comparable: comparableTitle(parts.title),
      presentationCount: row.presentationCount,
    }
    const position = indexed.push(song) - 1
    const pieces = piecesOf(song.comparable)
    pieceCounts.push(pieces.size)
    for (const piece of pieces) {
      const positions = songsWith.get(piece)
      if (positions) positions.push(position)
      else songsWith.set(piece, [position])
    }

    const [, initials, digits] = parts.number?.match(/^(?:(.+) )?(\d+)$/) ?? []
    if (digits && row.categoryId !== null) {
      const songbook = songbooks.get(row.categoryId) ?? {
        name: row.categoryName ?? '',
        initials: initials ?? null,
        songsByNumber: new Map<number, IndexedSong>(),
      }
      songbooks.set(row.categoryId, songbook)
      const number = Number(digits)
      if (!songbook.songsByNumber.has(number))
        songbook.songsByNumber.set(number, song)
    }
  }

  return {
    songbooks: [...songbooks.values()],
    findByTitle(title) {
      const pieces = piecesOf(title)
      const shared = new Map<number, number>()
      for (const piece of pieces) {
        for (const position of songsWith.get(piece) ?? []) {
          shared.set(position, (shared.get(position) ?? 0) + 1)
        }
      }
      const found: { song: IndexedSong; likeness: number }[] = []
      for (const [position, count] of shared) {
        const song = indexed[position] as IndexedSong
        const likeness = withCutShort(
          title,
          song.comparable,
          (2 * count) / (pieces.size + (pieceCounts[position] as number)),
        )
        if (likeness >= LEAST_LIKENESS) found.push({ song, likeness })
      }
      return found
        .sort(
          (a, b) =>
            b.likeness - a.likeness ||
            b.song.presentationCount - a.song.presentationCount ||
            a.song.id - b.song.id,
        )
        .slice(0, MAX_FOUND)
    },
  }
}
