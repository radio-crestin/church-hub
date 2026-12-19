import { assertUdpPortFree } from './assertUdpPortFree'
import { FFMPEG_BASE_ARGS } from './ffmpegBaseArgs'
import { startStreamEngine } from './streamEngine'
import { getListenHost } from '../../../../utils/listenHost'
import { relayBroadcastArgs } from '../../../mixing/broadcast/output/relayBroadcastArgs'
import { getIngestKey } from '../config/ingestKey'
import { srtListenerUrl } from '../config/ingestUrls'
import { teeOutputArgs } from '../outputs/teeOutputArgs'

/**
 * FLV's codec tags for H.264 (7) and AAC (10). The tee muxer keeps the
 * input's MPEG-TS tags, which FLV refuses; MPEG-TS (the HLS) ignores tags.
 */
const FLV_TAGS = ['-tag:v', '7', '-tag:a', '10']

/**
 * The `obs-relay` source: FFmpeg listens for OBS on the ingest port (every
 * interface, so OBS on another computer reaches it), as an SRT listener
 * that lets in only a caller with the ingest key as its passphrase, and
 * copies OBS's MPEG-TS, never re-encoding, to YouTube and the local HLS
 * folder. When OBS stops and comes back, it listens again and the same HLS
 * goes on. When the broadcast mix goes to the relay (CH-299), its feed is
 * the stream's sound instead of OBS's. `signal` (Stop) ends it before FFmpeg
 * starts.
 */
export async function startRelayStream({
  hlsDir,
  youtubeUrl,
  port,
  signal,
}: {
  hlsDir: string
  youtubeUrl: string | null
  port: number
  signal: AbortSignal
}): Promise<void> {
  const host = getListenHost()
  await assertUdpPortFree(port, host)
  signal.throwIfAborted()
  const key = getIngestKey()
  await startStreamEngine({
    source: 'obs-relay',
    hlsDir,
    youtubeUrl,
    encoder: 'copy',
    secrets: [
      key,
      ...(youtubeUrl ? [youtubeUrl.split('/').at(-1) as string] : []),
    ],
    args: (append) => {
      const broadcast = relayBroadcastArgs(1)
      return [
        ...FFMPEG_BASE_ARGS,
        '-f',
        'mpegts',
        '-i',
        srtListenerUrl(host, port, key),
        ...(broadcast?.input ?? []),
        '-map',
        '0:v',
        '-map',
        broadcast?.audioMap ?? '0:a?',
        '-c',
        'copy',
        ...(youtubeUrl ? FLV_TAGS : []),
        ...teeOutputArgs({ youtubeUrl, append, adtsAudio: true }),
      ]
    },
  })
}
