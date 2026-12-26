import type { AudioFormat } from '../music/types'
import type { LinkedSong } from '../song-music/types'

/** What plays next: as added, at random, or by how often each was played. */
export type QueueOrder = 'in_order' | 'random' | 'most_played' | 'least_played'

export const QUEUE_ORDERS: QueueOrder[] = [
  'in_order',
  'random',
  'most_played',
  'least_played',
]

/** The player's error when the audio server could not play a track. */
export const PLAY_FAILED = 'play_failed'

export interface QueueItemSummary {
  id: number
  fileId: number
  filename: string
  title?: string
  artist?: string
  duration?: number
  /** The song it plays, once a person confirmed it. */
  song: LinkedSong | null
}

/** The longest fade Stop can be given (Settings > Music). */
export const MAX_STOP_FADE_SECONDS = 15

/** Settings > Music. */
export interface MusicSettings {
  /** How long Stop fades the music out; 0 stops it at once. */
  stopFadeSeconds: number
  /** The volume goes to 0 after Stop or Pause is pressed. */
  zeroVolumeAfterStop: boolean
  /** The music's volume and the computer's own (Windows) are one. */
  syncSystemVolume: boolean
}

export interface MusicPlayerState extends MusicSettings {
  isPlaying: boolean
  /** Stopped, and fading out: Play brings it back, Stop ends it at once. */
  isStopping: boolean
  /** The current track is a MIDI file whose audio is being made. */
  isPreparing: boolean
  currentTime: number
  duration: number
  volume: number
  isMuted: boolean
  queueOrder: QueueOrder
  /** After the last track, the queue starts again from its first. */
  loop: boolean
  /** A linked MIDI tune plays again until its song's last verse. */
  repeatVerses: boolean
  /** The volume starts at 0 when Church Hub starts, not at the last one set. */
  startAtZeroVolume: boolean
  /** Whether this computer's own volume can be followed. */
  canSyncSystemVolume: boolean
  currentIndex: number
  queueLength: number
  currentTrack: CurrentTrack | null
  queue: QueueItemSummary[]
  /** PLAY_FAILED: the audio server could not play the current track. */
  error: typeof PLAY_FAILED | null
  /** When a track was last counted as played (epoch ms): the lists' play counts are then out of date. */
  playCountedAt: number
  updatedAt: number
}

export interface CurrentTrack {
  id: number
  fileId: number
  path: string
  filename: string
  title?: string
  artist?: string
  album?: string
  duration?: number
  /** None for a presentation's own music. */
  format?: AudioFormat
  song: LinkedSong | null
}

export interface NowPlayingItem {
  id: number
  fileId: number
  sortOrder: number
  createdAt: Date
  file: {
    id: number
    path: string
    filename: string
    title: string | null
    artist: string | null
    album: string | null
    duration: number | null
    playCount: number
    format: AudioFormat
    song: LinkedSong | null
  }
}

export type MusicPlayerCommand =
  | { type: 'play' }
  | { type: 'pause' }
  /** Fades out first, unless `atOnce`; `pressed` by a person, not by a program. */
  | { type: 'stop'; atOnce?: boolean; pressed?: boolean }
  | { type: 'seek'; time: number }
  | { type: 'volume'; level: number }
  | { type: 'mute'; muted: boolean }
  | { type: 'next' }
  | { type: 'previous' }
  | { type: 'play_index'; index: number }
  | { type: 'play_file'; fileId: number }
