import type { ChildProcess } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { killAndWait } from './kill-and-wait'
import { spawnTracked } from './spawn-tracked'
import { TEST_FFMPEG } from './test-ffmpeg'

const SEGMENT_SECONDS = 2

export interface PlayableHls {
  stop: () => Promise<void>
}

/**
 * Stands in for the stream engine's ffmpeg where a browser must really play
 * the video (startFakeHlsProducer's segments are only valid containers): a
 * test picture and tone, H.264 + AAC, as it happens, in `dir` (a stream's
 * `<streams>/<folder>/hls/`), with the engine's own HLS options.
 */
export function startPlayableHls(dir: string): PlayableHls {
  mkdirSync(dir, { recursive: true })
  const child: ChildProcess = spawnTracked(
    TEST_FFMPEG,
    [
      ...['-hide_banner', '-loglevel', 'error'],
      ...['-re', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=15'],
      ...['-re', '-f', 'lavfi', '-i', 'sine=frequency=440'],
      ...['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p'],
      ...['-g', String(15 * SEGMENT_SECONDS), '-sc_threshold', '0'],
      ...['-c:a', 'aac', '-ac', '2'],
      ...['-f', 'hls', '-hls_time', String(SEGMENT_SECONDS)],
      ...['-hls_playlist_type', 'event'],
      '-hls_flags',
      'program_date_time+temp_file+independent_segments+omit_endlist',
      ...['-hls_segment_filename', join(dir, 'segment_%05d.ts')],
      join(dir, 'index.m3u8'),
    ],
    { stdio: 'ignore' },
  )
  return { stop: () => killAndWait([child]) }
}
