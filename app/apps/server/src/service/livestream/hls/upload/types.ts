import type { Bucket, S3Storage } from '../../../s3-storage'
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
  /** Its watch page on the hub, once it is published there. */
  watchUrl: string | null
  /** Why it has none, for the operator to put right. */
  watchProblem: StreamSession['watchProblem']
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

/**
 * What an upload has done, kept next to the stream's files
 * (`<folder>/hls-upload.json`) so one cut short by a crash or a restart is
 * finished at the next start.
 */
export interface HlsUploadProgress {
  session: Omit<StreamSession, 'localDir'>
  /** Where in the bucket it goes: a resume goes nowhere else. */
  storage: Pick<S3Storage, 'endpoint' | 'bucket' | 'pathPrefix'>
  hlsUrl: string
  /** The stream's 0:00 on YouTube: when `stream.started` went out. */
  zeroAt: number | null
  uploaded: number
  videoUploaded: number
  /** Each discontinuity's first segment (by index) → its first video PTS. */
  groupPts: Record<number, number | null>
  peakBandwidth: number
  masterBandwidth: number
  endedAt: number | null
  done: boolean
}

/** One stream's upload, from its Start to the last file in the bucket. */
export interface HlsUpload extends HlsUploadProgress {
  session: StreamSession
  storage: S3Storage
  bucket: Bucket
  /** Its live events, one JSON line each, in order. */
  events: string[]
  /** How many of them the bucket's events.jsonl holds, and since when. */
  eventsUploaded: number
  eventsUploadedAt: number
  /** How many of them the copy here holds, and since when. */
  eventsSaved: number
  eventsSavedAt: number
  /** The text on screen, change by change, from the stream's start. */
  textChanges: TextChange[]
  /** The engine's playlist as last read here; null until it appears. */
  playlist: MediaPlaylist | null
  /** When its playlist last listed a new segment (epoch ms). */
  lastNewSegmentAt: number
  /** How many segments the bucket's playlists list, and since when. */
  listed: number
  listedAt: number
  /** Failed passes in a row: the next try waits longer. */
  failures: number
  lastError: string | null
}
