import type { Bucket } from '../../../s3-storage'
import type { StreamSession } from '../../stream-session'
import type { MediaPlaylist } from '../playlist/types'
import type { TextChange } from '../subtitles/types'

/**
 * Where a stream's upload stands, as the Live Stream page shows it:
 * - `idle`: no stream has uploaded since Church Hub started
 * - `live`: the stream runs; what it writes goes up as it comes
 * - `finishing`: the stream stopped; the rest goes up
 * - `done`: everything is in the bucket
 */
export interface HlsUploadStatus {
  state: 'idle' | 'live' | 'finishing' | 'done'
  /** The stream's folder in the bucket (and on this PC). */
  folder: string | null
  hlsUrl: string | null
  /** metadata/events.jsonl's public URL. */
  eventsUrl: string | null
  /** The stream has video here (its local playlist appeared). */
  hasVideo: boolean
  segmentsUploaded: number
  /** Segments written here and not yet in the bucket. */
  segmentsWaiting: number
  /** Seconds of video waiting to go up. */
  behindSeconds: number
  lastError: string | null
  /** When the status last changed (epoch ms). */
  updatedAt: number
}

/** One stream's upload, from its Start to the last file in the bucket. */
export interface HlsUpload {
  session: StreamSession
  bucket: Bucket
  hlsUrl: string
  /** Its live events, one JSON line each, in order. */
  events: string[]
  /** How many of them the bucket's events.jsonl holds, and since when. */
  eventsUploaded: number
  eventsUploadedAt: number
  /** The text on screen, change by change, from the stream's start. */
  textChanges: TextChange[]
  /** The engine's playlist as last read here; null until it appears. */
  playlist: MediaPlaylist | null
  /** How many of its segments are in the bucket, subtitles too (in order). */
  uploaded: number
  /** How many of their videos are (one ahead while its subtitles wait). */
  videoUploaded: number
  /** How many of them the bucket's playlists list. */
  listed: number
  /** The first video PTS (90 kHz): the subtitles' 0:00. */
  firstPts: number | null
  /** Highest bits per second of a segment so far. */
  peakBandwidth: number
  /** The bandwidth the bucket's master playlist states; 0 before it is up. */
  masterBandwidth: number
  /** When the session ended (epoch ms); null while it runs. */
  endedAt: number | null
  /** Failed steps in a row: the next try waits longer. */
  failures: number
  lastError: string | null
  done: boolean
}
