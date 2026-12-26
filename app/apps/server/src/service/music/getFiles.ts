import { and, asc, desc, eq, isNotNull, like, or, sql } from 'drizzle-orm'

import { toMusicFile } from './toMusicFile'
import type { GetFilesInput, MusicFile } from './types'
import { getDatabase } from '../../db'
import { musicFiles, songMusicLinks, songs } from '../../db/schema'
import {
  confirmedLinkOfFile,
  linkedSongColumns,
  songOfLink,
} from '../song-music/linkedSongJoin'

function selectFiles() {
  return getDatabase()
    .select({ file: musicFiles, song: linkedSongColumns })
    .from(musicFiles)
    .leftJoin(songMusicLinks, confirmedLinkOfFile)
    .leftJoin(songs, songOfLink)
}

/**
 * The library's tracks, by title; `recent` keeps only the played ones, the
 * last played first. `search` matches the title, artist, album, file name or
 * the linked song's title.
 */
export function getFiles(input: GetFilesInput = {}): MusicFile[] {
  const conditions = []

  if (input.folderId) {
    conditions.push(eq(musicFiles.folderId, input.folderId))
  }

  if (input.recent) {
    conditions.push(isNotNull(musicFiles.lastPlayedAt))
  }

  if (input.format) {
    conditions.push(eq(musicFiles.format, input.format))
  }

  if (input.artist) {
    conditions.push(like(musicFiles.artist, `%${input.artist}%`))
  }

  if (input.album) {
    conditions.push(like(musicFiles.album, `%${input.album}%`))
  }

  if (input.search) {
    const searchPattern = `%${input.search}%`
    conditions.push(
      or(
        like(musicFiles.title, searchPattern),
        like(musicFiles.artist, searchPattern),
        like(musicFiles.album, searchPattern),
        like(musicFiles.filename, searchPattern),
        like(songs.title, searchPattern),
      ),
    )
  }

  let query = selectFiles().orderBy(
    input.recent
      ? desc(musicFiles.lastPlayedAt)
      : asc(
          sql`coalesce(${songs.title}, ${musicFiles.title}, ${musicFiles.filename}) collate nocase`,
        ),
  )

  if (conditions.length > 0) {
    query = query.where(and(...conditions)) as typeof query
  }

  if (input.limit) {
    query = query.limit(input.limit) as typeof query
  }

  if (input.offset) {
    query = query.offset(input.offset) as typeof query
  }

  return query.all().map(({ file, song }) => toMusicFile(file, song))
}

export function getFileById(id: number): MusicFile | null {
  const row = selectFiles().where(eq(musicFiles.id, id)).get()
  return row ? toMusicFile(row.file, row.song) : null
}
