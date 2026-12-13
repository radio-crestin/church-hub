/** The local HLS folder's files (docs/livestream-hub.md). */
export const HLS_PLAYLIST = 'index.m3u8'
export const HLS_SEGMENTS = 'segment_%05d.ts'

/**
 * YouTube's output runs in its own thread (the fifo muxer) and reconnects
 * by itself when YouTube drops it, dropping what does not fit rather than
 * holding up the HLS output.
 */
const YOUTUBE_FIFO =
  'attempt_recovery=1:recover_any_error=1:drop_pkts_on_overflow=1:restart_with_keyframe=1:recovery_wait_time=2:queue_size=1500'

/** A URL as a tee slave: its `\`, `'` and `|` escaped. */
const teeUrl = (url: string) => url.replace(/[\\'|]/g, '\\$&')

/**
 * One FFmpeg output, the tee muxer, to YouTube (when `youtubeUrl`) and to
 * the local HLS folder (FFmpeg runs in it, so its paths are bare names, with
 * no drive letter or backslash to escape). Either may fail (`onfail=ignore`)
 * without stopping the other.
 *
 * The HLS: an EVENT playlist with PROGRAM-DATE-TIME, 4 s segments, each
 * listed once complete. No ENDLIST while the stream lasts, even when OBS
 * drops and the relay starts again (`append`: the same playlist goes on,
 * numbering on, after a DISCONTINUITY); appendEndList ends it at Stop.
 */
export function teeOutputArgs({
  youtubeUrl,
  append,
  adtsAudio = false,
}: {
  youtubeUrl: string | null
  append: boolean
  /** AAC in ADTS (OBS's MPEG-TS): FLV takes it as AudioSpecificConfig. */
  adtsAudio?: boolean
}): string[] {
  const flags = [
    'program_date_time',
    'temp_file',
    'independent_segments',
    'omit_endlist',
    ...(append ? ['append_list'] : []),
  ].join('+')
  const hls = `[f=hls:use_fifo=0:onfail=ignore:hls_time=4:hls_playlist_type=event:hls_flags=${flags}:hls_segment_filename=${HLS_SEGMENTS}]${HLS_PLAYLIST}`
  if (!youtubeUrl) return ['-f', 'tee', hls]
  const bsfs = adtsAudio ? ':bsfs/a=aac_adtstoasc' : ''
  const youtube = `[f=flv:flvflags=no_duration_filesize:onfail=ignore${bsfs}]${teeUrl(youtubeUrl)}`
  return [
    '-use_fifo',
    '1',
    '-fifo_options',
    YOUTUBE_FIFO,
    '-f',
    'tee',
    `${youtube}|${hls}`,
  ]
}
