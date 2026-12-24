import { ensureObsFeeds } from './ensureObsFeeds'
import { setObsFeedStatus } from './obsFeedStatus'
import { removeObsFeeds } from './removeObsFeeds'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { obsRequester } from '../../obs/obsRequester'
import { readBroadcast } from '../store/readBroadcast'

let last: Promise<void> = Promise.resolve()

/**
 * Brings OBS in line with the broadcast mix's output: its feed made and in every scene while the mix is enabled
 * with OBS as its target, removed otherwise. Runs on start, on a target change, when OBS connects and when its scenes change; OBS not
 * connected: nothing to do until it is. A failure is logged and shown in the output status, never thrown. One at a time: two at once would
 * both find a scene without the feed and add it, and OBS plays a source that is in a scene twice twice as loud.
 */
export function syncObsFeeds(): Promise<void> {
  last = last.then(bringInLine, bringInLine)
  return last
}

async function bringInLine(): Promise<void> {
  if (!obsConnection.isConnected()) {
    setObsFeedStatus(null)
    return
  }
  const { config, live } = readBroadcast()
  const { output } = config
  const obs = obsRequester()
  try {
    if (live.enabled && output.target === 'obs' && output.port !== 0) {
      setObsFeedStatus(await ensureObsFeeds(obs, output.port))
    } else {
      await removeObsFeeds(obs)
      setObsFeedStatus(null)
    }
  } catch (error) {
    mixingLogger.error('Broadcast mix: OBS feeds could not be set up', {
      error: String(error),
    })
  }
  emitMixingEvent({ type: 'broadcast' })
}
