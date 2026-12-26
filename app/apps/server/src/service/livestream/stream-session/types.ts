/**
 * Where the livestream's video comes from:
 * - `obs-direct`: OBS streams to YouTube itself; Church Hub only drives it.
 * - `obs-relay`: OBS streams to Church Hub (RTMP), whose ffmpeg sends it on.
 * - `camera`: Church Hub's ffmpeg captures a camera and microphone, no OBS.
 */
export type StreamSource = 'obs-direct' | 'obs-relay' | 'camera'

/**
 * One livestream, from Start to Stop. Its `folder` names the stream
 * everywhere it is kept: `<data>/streams/<folder>/` on this PC and
 * `<prefix>/<folder>/` in the S3 bucket.
 *
 * The local HLS contract (relay and camera sources): the stream engine's
 * ffmpeg writes `hlsDirOf(session)/index.m3u8` (an EVENT playlist with
 * EXT-X-PROGRAM-DATE-TIME, EXT-X-ENDLIST once stopped) and its segments
 * `segment_00000.ts`, `segment_00001.ts`, … next to it, each listed only once
 * complete; the HLS uploader reads them from there.
 */
export interface StreamSession {
  /**
   * Unique id: 128 random bits, hex. Its folder's name carries it, so the
   * address of one public video never leads to the church's others.
   */
  id: string
  /** `2026-12-13_10-00_<id>`: the stream's local and S3 folder name. */
  folder: string
  source: StreamSource
  /** When Start was pressed (epoch ms): the stream's 0:00. */
  startedAt: number
  title: string | null
  youtubeUrl: string | null
  broadcastId: string | null
  /** The public master playlist, once the HLS uploader serves this stream. */
  hlsUrl: string | null
  /** Where anyone watches it on the hub, once it is published there. */
  watchUrl: string | null
  /** What keeps it off the hub: its bucket lists its files to anyone. */
  watchProblem: 'lists_files' | null
  /** A picture from the video, next to it in the bucket; null until there is one. */
  posterUrl: string | null
  /** `<data>/streams/<folder>` (or CHURCH_HUB_STREAMS_DIR): its files here. */
  localDir: string
}

export interface StreamSessionChange {
  type: 'started' | 'updated' | 'ended'
  session: StreamSession
}
