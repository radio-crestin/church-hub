import { type ChildProcess, spawn } from 'node:child_process'

import { killAndWait } from './temp-dir'
import { TEST_FFMPEG } from './test-ffmpeg'

/**
 * What OBS does when it streams to a custom server: a test picture and tone,
 * H.264 + AAC with a keyframe every 2 s, pushed over RTMP to `server/key`.
 */
export interface FakeObsPush {
  stop: () => Promise<void>
}

export function startFakeObsPush(server: string, key: string): FakeObsPush {
  const child: ChildProcess = spawn(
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
      'flv',
      `${server}/${key}`,
    ],
    { stdio: 'ignore' },
  )
  return { stop: () => killAndWait([child]) }
}
