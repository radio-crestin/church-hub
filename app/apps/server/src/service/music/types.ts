import type { LinkedSong } from '../song-music/types'

export type AudioFormat = 'mp3' | 'wav' | 'ogg' | 'm4a' | 'flac' | 'midi'

/** The files the library takes in, by their extension. */
export const AUDIO_FORMATS: Readonly<Record<string, AudioFormat>> = {
  mp3: 'mp3',
  wav: 'wav',
  ogg: 'ogg',
  m4a: 'm4a',
  flac: 'flac',
  mid: 'midi',
  midi: 'midi',
  kar: 'midi',
}

export interface MusicFolder {
  id: number
  path: string
  name: string
  isRecursive: boolean
  lastSyncAt: number | null
  fileCount: number
  createdAt: number
  updatedAt: number
}

export interface AddFolderInput {
  path: string
  name?: string
  isRecursive?: boolean
}

export interface MusicFile {
  id: number
  folderId: number
  path: string
  filename: string
  title: string | null
  artist: string | null
  album: string | null
  genre: string | null
  year: number | null
  trackNumber: number | null
  duration: number | null
  format: AudioFormat
  fileSize: number | null
  lastModified: number | null
  playCount: number
  lastPlayedAt: number | null
  /** The song it plays, once a person confirmed it (service/song-music). */
  song: LinkedSong | null
  createdAt: number
  updatedAt: number
}

export interface GetFilesInput {
  folderId?: number
  recent?: boolean
  search?: string
  artist?: string
  album?: string
  format?: AudioFormat
  limit?: number
  offset?: number
}

export interface MusicPlaylist {
  id: number
  name: string
  description: string | null
  itemCount: number
  totalDuration: number
  createdAt: number
  updatedAt: number
}

export interface UpsertPlaylistInput {
  id?: number
  name: string
  description?: string | null
}

export interface MusicPlaylistItem {
  id: number
  playlistId: number
  fileId: number
  sortOrder: number
  file: MusicFile
  createdAt: number
}

export interface MusicPlaylistWithItems extends MusicPlaylist {
  items: MusicPlaylistItem[]
}

export interface AddToPlaylistInput {
  playlistId: number
  fileId: number
  afterItemId?: number
}

export interface ReorderPlaylistItemsInput {
  itemIds: number[]
}

export interface SyncResult {
  success: boolean
  filesAdded: number
  filesRemoved: number
  filesUpdated: number
  errors: string[]
}

export interface OperationResult {
  success: boolean
  error?: string
}
