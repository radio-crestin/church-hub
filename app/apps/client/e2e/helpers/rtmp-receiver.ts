import { type ChildProcess, spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { freePort } from './free-port'
import { killAndWait } from './temp-dir'
import { TEST_FFMPEG } from './test-ffmpeg'

/**
 * A stand-in for YouTube's RTMP ingestion: FFmpeg listening on 127.0.0.1,
 * keeping what it receives in a file, so a spec can check the stream got
 * there. `ingestionAddress` and `streamName` are what liveStreams.list
 * (part=cdn) gives (mock-youtube-api.ts).
 */
export interface RtmpReceiver {
  ingestionAddress: string
  streamName: string
  /** Bytes received so far. */
  received: () => number
  close: () => Promise<void>
}

/**
 * How long one listen waits for a stream: an open receiver listens again
 * after it, and a listener orphaned by a killed worker (its close() never
 * ran) gives up by itself.
 */
const LISTEN_TIMEOUT_S = 120

export async function startRtmpReceiver(
  dir: string,
  streamName: string,
): Promise<RtmpReceiver> {
  const port = await freePort()
  const ingestionAddress = `rtmp://127.0.0.1:${port}/live2`
  const files: string[] = []
  let child: ChildProcess | null = null
  let relisten: ReturnType<typeof setTimeout> | null = null
  let closed = false
  // One stream per listen: listen again after each (FFmpeg reconnecting),
  // never once closed, even when it closes between two listens.
  const listen = () => {
    relisten = null
    if (closed) return
    const file = join(dir, `youtube-received-${files.length}.flv`)
    files.push(file)
    const listener = spawn(
      TEST_FFMPEG,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-timeout',
        String(LISTEN_TIMEOUT_S),
        '-listen',
        '1',
        '-i',
        `${ingestionAddress}/${streamName}`,
        '-c',
        'copy',
        '-f',
        'flv',
        '-y',
        file,
      ],
      { stdio: 'ignore' },
    )
    child = listener
    listener.once('exit', () => {
      if (!closed) relisten = setTimeout(listen, 200)
    })
  }
  listen()
  return {
    ingestionAddress,
    streamName,
    received: () =>
      files
        .filter((file) => existsSync(file))
        .reduce((total, file) => total + statSync(file).size, 0),
    close: async () => {
      closed = true
      if (relisten) clearTimeout(relisten)
      if (child) await killAndWait([child])
    },
  }
}
