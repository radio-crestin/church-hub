import { assertPortFree } from './assertPortFree'
import { FFMPEG_BASE_ARGS } from './ffmpegBaseArgs'
import { startStreamEngine } from './streamEngine'
import { getListenHost } from '../../../../utils/listenHost'
import { getIngestKey } from '../config/ingestKey'
import { INGEST_APP } from '../config/ingestServerUrls'
import { teeOutputArgs } from '../outputs/teeOutputArgs'

/**
 * The `obs-relay` source: FFmpeg listens for OBS on the ingest port (every
 * interface, so OBS on another computer reaches it) and copies its stream,
 * never re-encoding, to YouTube and the local HLS folder. When OBS stops
 * and comes back, it listens again and the same HLS goes on.
 */
export async function startRelayStream({
  hlsDir,
  youtubeUrl,
  port,
}: {
  hlsDir: string
  youtubeUrl: string | null
  port: number
}): Promise<void> {
  const host = getListenHost()
  await assertPortFree(port, host)
  const key = getIngestKey()
  const input = `rtmp://${host}:${port}/${INGEST_APP}/${key}`
  await startStreamEngine({
    source: 'obs-relay',
    hlsDir,
    youtubeUrl,
    encoder: 'copy',
    secrets: [
      key,
      ...(youtubeUrl ? [youtubeUrl.split('/').at(-1) as string] : []),
    ],
    args: (append) => [
      ...FFMPEG_BASE_ARGS,
      '-listen',
      '1',
      '-i',
      input,
      '-map',
      '0:v',
      '-map',
      '0:a?',
      '-c',
      'copy',
      ...teeOutputArgs({ youtubeUrl, append }),
    ],
  })
}
