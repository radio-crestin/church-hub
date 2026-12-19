import { relayUsesBroadcast } from './relayBroadcastArgs'
import { relayFeedUrl } from './relayFeedUrl'
import {
  isStreamEngineRunning,
  restartStreamEngine,
} from '../../../livestream/stream-engine/engine/streamEngine'

/**
 * Restarts the running relay or camera stream when the broadcast mix should come or go as its sound: the output
 * turned to the relay or away, the mix feed came up or went down. Nothing restarts while it stays the same.
 */
export function syncRelayFeed(): void {
  if (!isStreamEngineRunning()) return
  const wanted = relayFeedUrl() !== null
  if (wanted === relayUsesBroadcast()) return
  restartStreamEngine(
    wanted
      ? 'the broadcast mix is its sound now'
      : "the broadcast mix's feed went: back to the source's own sound",
  )
}
