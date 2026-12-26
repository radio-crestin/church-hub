import { asc, eq } from 'drizzle-orm'

import { toMusicFile } from './toMusicFile'
import type {
  MusicPlaylist,
  MusicPlaylistItem,
  MusicPlaylistWithItems,
} from './types'
import { getDatabase } from '../../db'
import {
  musicFiles,
  musicPlaylistItems,
  musicPlaylists,
  songMusicLinks,
  songs,
} from '../../db/schema'
import {
  confirmedLinkOfFile,
  linkedSongColumns,
  songOfLink,
} from '../song-music/linkedSongJoin'

export function getPlaylists(): MusicPlaylist[] {
  const db = getDatabase()

  const rows = db.select().from(musicPlaylists).all()

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    itemCount: row.itemCount,
    totalDuration: row.totalDuration,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  }))
}

export function getPlaylistById(id: number): MusicPlaylistWithItems | null {
  const db = getDatabase()

  const playlist = db
    .select()
    .from(musicPlaylists)
    .where(eq(musicPlaylists.id, id))
    .get()

  if (!playlist) return null

  const items = db
    .select({
      item: musicPlaylistItems,
      file: musicFiles,
      song: linkedSongColumns,
    })
    .from(musicPlaylistItems)
    .innerJoin(musicFiles, eq(musicPlaylistItems.fileId, musicFiles.id))
    .leftJoin(songMusicLinks, confirmedLinkOfFile)
    .leftJoin(songs, songOfLink)
    .where(eq(musicPlaylistItems.playlistId, id))
    .orderBy(asc(musicPlaylistItems.sortOrder))
    .all()

  const mappedItems: MusicPlaylistItem[] = items.map((row) => ({
    id: row.item.id,
    playlistId: row.item.playlistId,
    fileId: row.item.fileId,
    sortOrder: row.item.sortOrder,
    createdAt: row.item.createdAt.getTime(),
    file: toMusicFile(row.file, row.song),
  }))

  return {
    id: playlist.id,
    name: playlist.name,
    description: playlist.description,
    itemCount: playlist.itemCount,
    totalDuration: playlist.totalDuration,
    createdAt: playlist.createdAt.getTime(),
    updatedAt: playlist.updatedAt.getTime(),
    items: mappedItems,
  }
}
