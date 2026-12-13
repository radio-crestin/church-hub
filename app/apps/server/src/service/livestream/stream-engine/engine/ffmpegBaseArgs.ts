/**
 * Every stream FFmpeg's start: no banner, each log line tagged with its
 * level (ffmpegLogLevel), and its progress as key=value on stdout every 2 s.
 */
export const FFMPEG_BASE_ARGS = [
  '-hide_banner',
  '-nostats',
  '-loglevel',
  'level+info',
  '-progress',
  'pipe:1',
  '-stats_period',
  '2',
]
