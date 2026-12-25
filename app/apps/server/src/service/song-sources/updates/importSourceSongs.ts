import { fixSongLetters, type SourceSong } from '@church-hub/song-formats'

import { sourceLyricsHash } from './sourceLyricsHash'
import type { SongRef } from './types'
import { getRawDatabase } from '../../../db'
import {
  type BatchImportSongInput,
  batchImportSongs,
  batchUpdateSearchIndex,
  fillContentHashes,
  getAllCategories,
  hasSourceSong,
  stampSourceHashes,
  upsertCategory,
} from '../../songs'
import type { SongSource } from '../types'

/** The source's song as a library song, with Romanian's letters (fixSongLetters). */
function toBatchSong(
  source: SongSource,
  { id, parsed, sourceFilename }: SourceSong,
): BatchImportSongInput {
  const { metadata } = parsed
  // The library filters its songs by tag: a catalogue's book or theme.
  const collection = source.catalogue ? (metadata.book ?? metadata.theme) : null
  return fixSongLetters({
    title: parsed.title,
    sourceFilename,
    sourceId: source.id,
    sourceSongId: id,
    author: metadata.author,
    copyright: metadata.copyright,
    ccli: metadata.ccli,
    tempo: metadata.tempo,
    timeSignature: metadata.timeSignature,
    theme: metadata.theme,
    altTheme: metadata.altTheme,
    hymnNumber: metadata.hymnNumber,
    keyLine: metadata.keyLine,
    presentationOrder: metadata.presentationOrder,
    ...(collection && { tagNames: [collection] }),
    slides: parsed.slides.map((slide, index) => ({
      content: slide.htmlContent,
      sortOrder: index,
      label: slide.label ?? null,
    })),
  })
}

/** The source's category, created the first time a source adds songs. */
function sourceCategoryId(source: SongSource): number | null {
  const existing = getAllCategories().find(
    (category) => category.name === source.categoryName,
  )
  return (
    existing?.id ?? upsertCategory({ name: source.categoryName })?.id ?? null
  )
}

const CHUNK = 500

function titlesOf(ids: number[]): SongRef[] {
  const songs: SongRef[] = []
  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK)
    const marks = chunk.map(() => '?').join(',')
    const rows = getRawDatabase()
      .query(`SELECT id, title FROM songs WHERE id IN (${marks})`)
      .all(...chunk) as SongRef[]
    songs.push(...rows)
  }
  return songs
}

/** Without the songs the library has by now, and without the same words twice. */
function withoutOwned(sourceId: string, songs: SourceSong[]): SourceSong[] {
  fillContentHashes()
  const seen = new Set<string>()
  return songs.filter((song) => {
    const hash = sourceLyricsHash(song)
    if (hasSourceSong(sourceId, song.id, hash)) return false
    if (hash === null) return true
    if (seen.has(hash)) return false
    seen.add(hash)
    return true
  })
}

/**
 * Adds songs to the library in the source's category, in one bulk write;
 * returns those added. Throws when the write failed: nothing was added.
 */
export function importSourceSongs(
  source: SongSource,
  songs: SourceSong[],
): SongRef[] {
  const lacking = withoutOwned(source.id, songs)
  if (lacking.length === 0) return []
  const result = batchImportSongs(
    lacking.map((song) => toBatchSong(source, song)),
    sourceCategoryId(source),
    false,
    false,
  )
  stampSourceHashes(result.songIds)
  batchUpdateSearchIndex(result.songIds)
  const added = titlesOf(result.songIds)
  const seen = result.successCount + result.skippedCount + result.failedCount
  if (added.length < result.songIds.length || seen < lacking.length) {
    throw new Error(`The songs were not added: ${result.errors.at(-1)}`)
  }
  return added
}
