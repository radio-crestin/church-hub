/** One segment of a media playlist. */
export interface HlsSegment {
  /** As the playlist lists it: `segment_00000.ts`. */
  uri: string
  /** EXTINF, in seconds. */
  duration: number
  /** EXT-X-PROGRAM-DATE-TIME (epoch ms): the wall-clock time of its start. */
  programDateTime: number | null
  /** An EXT-X-DISCONTINUITY comes before it. */
  discontinuity: boolean
}

/** A media playlist, as the stream engine's ffmpeg writes it. */
export interface MediaPlaylist {
  targetDuration: number
  mediaSequence: number
  segments: HlsSegment[]
  /** EXT-X-ENDLIST: the stream is over. */
  ended: boolean
}
