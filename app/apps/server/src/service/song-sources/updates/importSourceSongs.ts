import { fixSongLetters, type SourceSong } from '@church-hub/song-formats'

import type { SongRef } from './types'
import { getRawDatabase } from '../../../db'
import {
  type BatchImportSongInput,
  batchImportSongs,
  batchUpdateSearchIndex,
  getAllCategories,
  stampSourceHashes,
  upsertCategory,
} from '../../songs'
import type { SongSource } from '../types'

/** The source's song as a library song, with Romanian's letters (fixSongLetters). */
function toBatchSong(
  sourceId: string,
  { id, parsed, sourceFilename }: SourceSong,
): BatchImportSongInput {
  const { metadata } = parsed
  return fixSongLetters({
    title: parsed.title,
    sourceFilename,
    sourceId,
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

/** Adds songs to the library in the source's category; returns them. */
export function importSourceSongs(
  source: SongSource,
  songs: SourceSong[],
): SongRef[] {
  if (songs.length === 0) return []
  const result = batchImportSongs(
    songs.map((song) => toBatchSong(source.id, song)),
    sourceCategoryId(source),
    false,
    false,
  )
  stampSourceHashes(source.id)
  batchUpdateSearchIndex(result.songIds)
  return titlesOf(result.songIds)
}
