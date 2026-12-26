import type { LinkedSong } from '~/features/song-music/types'

export type AudioFormat = 'mp3' | 'wav' | 'ogg' | 'm4a' | 'flac' | 'midi'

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
  /** The song it plays, once a person confirmed it. */
  song: LinkedSong | null
  createdAt: number
  updatedAt: number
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

export interface SyncResult {
  success: boolean
  filesAdded: number
  filesRemoved: number
  filesUpdated: number
  errors: string[]
}

export interface QueueItem {
  queueId: string
  fileId: number
  path: string
  filename: string
  title?: string
  artist?: string
  album?: string
  duration?: number
  song?: LinkedSong | null
}

export interface QueueItemSummary {
  id: number
  fileId: number
  filename: string
  title?: string
  artist?: string
  duration?: number
  song?: LinkedSong | null
}

/** What plays next: as added, at random, or by how often each was played. */
export const QUEUE_ORDERS = [
  'in_order',
  'random',
  'most_played',
  'least_played',
] as const

export type QueueOrder = (typeof QUEUE_ORDERS)[number]

/** What the track list shows: the whole library, the played tracks, a playlist or a folder. */
export type LibraryView =
  | { kind: 'all' }
  | { kind: 'recent' }
  | { kind: 'playlist'; id: number }
  | { kind: 'folder'; id: number }

/** A track in the list; `playlistItemId` when it is listed from a playlist. */
export interface LibraryTrack extends MusicFile {
  playlistItemId?: number
}

/** Settings > Music, kept on the church computer. */
export interface MusicSettings {
  /** How long Stop fades the music out; 0 stops it at once. */
  stopFadeSeconds: number
  /** The volume goes to 0 after Stop or Pause is pressed. */
  zeroVolumeAfterStop: boolean
  /** The music's volume and Windows' own are one. */
  syncSystemVolume: boolean
}

export interface ServerPlayerState extends MusicSettings {
  isPlaying: boolean
  /** Stopped, and fading out: Play brings it back, Stop ends it at once. */
  isStopping: boolean
  /** The track is being made ready to play (a MIDI file's sound, the first time). */
  isPreparing: boolean
  currentTime: number
  duration: number
  volume: number
  isMuted: boolean
  queueOrder: QueueOrder
  loop: boolean
  /** A linked MIDI tune plays again until its song's last verse. */
  repeatVerses: boolean
  startAtZeroVolume: boolean
  /** Whether the church computer's own volume can be followed. */
  canSyncSystemVolume: boolean
  currentIndex: number
  queueLength: number
  currentTrack: {
    id: number
    fileId: number
    path: string
    filename: string
    title?: string
    artist?: string
    album?: string
    duration?: number
    format?: AudioFormat
    song?: LinkedSong | null
  } | null
  queue: QueueItemSummary[]
  /** 'play_failed': the computer could not play the current track. */
  error: 'play_failed' | null
  /** When a track was last counted as played: the lists' play counts are then out of date. */
  playCountedAt: number
  updatedAt: number
}

export interface MpvStatus {
  available: boolean
  installed: boolean
}
