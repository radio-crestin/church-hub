import { relayFeedUrl, relayTargeted } from './relayFeedUrl'
import { mixingLogger } from '../../logger'
import { addBroadcastEvent } from '../events/broadcastEvents'

let used = false

/** Whether the stream engine's FFmpeg now running took the broadcast mix as its audio. */
export const relayUsesBroadcast = (): boolean => used

/**
 * The broadcast mix as the relay's or camera stream's audio, for the FFmpeg about to start: its input (it will be
 * input `index`) and the audio map, or null to keep the source's own audio (the output is not the relay's, or its
 * feed is down: then that is logged, and the stream goes on with the source's sound).
 */
export function relayBroadcastArgs(
  index: number,
): { input: string[]; audioMap: string } | null {
  const url = relayFeedUrl()
  used = url !== null
  if (url) return { input: ['-f', 'mpegts', '-i', url], audioMap: `${index}:a` }
  if (relayTargeted()) {
    const message =
      "The stream starts with its source's own sound: the broadcast mix's feed is down"
    mixingLogger.warn(`Broadcast mix: ${message}`)
    addBroadcastEvent({ at: Date.now(), kind: 'output', message })
  }
  return null
}
