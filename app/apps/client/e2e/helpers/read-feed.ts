import type { ChildProcess } from 'node:child_process'

import { spawnTracked } from './spawn-tracked'
import { TEST_FFMPEG } from './test-ffmpeg'

/** What OBS's Media Source does: reads the broadcast mix's feed as an SRT caller, until it is killed or cut off. */
export const readFeed = (port: number): ChildProcess =>
  spawnTracked(
    TEST_FFMPEG,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      `srt://127.0.0.1:${port}?mode=caller&latency=120000`,
      '-f',
      'null',
      '-',
    ],
    { stdio: 'ignore' },
  )
