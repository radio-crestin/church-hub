import type { ChildProcess } from 'node:child_process'

import { killAndWait } from './kill-and-wait'
import { spawnTracked } from './spawn-tracked'
import { TEST_FFMPEG } from './test-ffmpeg'

/**
 * What OBS does when it streams to a custom SRT server: a test picture and
 * tone, H.264 + AAC with a keyframe every 2 s, in MPEG-TS to `url` (its
 * passphrase and options in the query).
 */
export interface FakeObsPush {
  stop: () => Promise<void>
}

export function startFakeObsPush(url: string): FakeObsPush {
  const child: ChildProcess = spawnTracked(
    TEST_FFMPEG,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-re',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=640x360:rate=30',
      '-re',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-g',
      '60',
      '-keyint_min',
      '60',
      '-sc_threshold',
      '0',
      '-c:a',
      'aac',
      '-f',
      'mpegts',
      url,
    ],
    { stdio: 'ignore' },
  )
  return { stop: () => killAndWait([child]) }
}
