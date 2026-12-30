import { ensureObsFeeds } from './ensureObsFeeds'
import { keepStraight } from './keepStraight'
import { mixIsHeard } from './mixIsHeard'
import { setObsFeedStatus } from './obsFeedStatus'
import { removeObsFeeds } from './removeObsFeeds'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { obsRequester } from '../../obs/obsRequester'
import { anothersSound } from '../../obs/owner/anothersSound'
import { mixFeedHeard } from '../../obs/sound/mixFeedHeard'
import { mixLeavesObs } from '../../obs/sound/mixLeavesObs'
import { readBroadcast } from '../store/readBroadcast'

let last: Promise<void> = Promise.resolve()

/**
 * Brings OBS in line with the broadcast mix's output: its feed made and in every scene while the mix is enabled
 * with OBS as its target, removed otherwise (what OBS played before it shown again first: mixLeavesObs). Runs on
 * start, on a target change, when OBS connects and when its scenes change; OBS not connected: nothing to do until it
 * is. Another Church Hub's sound in OBS is left as it is. A failure is logged and leaves no feed in the output status (so OBS doesn't count as playing it), never thrown. One at a time: two at once would both find a
 * scene without the feed and add it, and a source that is in a scene twice is heard twice as loud.
 */
export function syncObsFeeds(): Promise<void> {
  last = last.then(bringInLine, bringInLine)
  return last
}

async function bringInLine(): Promise<void> {
  if (!obsConnection.isConnected()) {
    setObsFeedStatus(null)
    emitMixingEvent({ type: 'broadcast' })
    return
  }
  const { config, live } = readBroadcast()
  const { output } = config
  const obs = obsRequester()
  try {
    if (await anothersSound(obs)) {
      setObsFeedStatus(null)
    } else if (live.enabled && output.target === 'obs' && output.port !== 0) {
      setObsFeedStatus(await ensureObsFeeds(obs, output.port))
      // OBS may have read the mix since before Church Hub reached it: nothing else tells then.
      if (mixIsHeard()) await mixFeedHeard()
    } else {
      await mixLeavesObs()
      await removeObsFeeds(obs)
      await keepStraight(obs)
      setObsFeedStatus(null)
    }
  } catch (error) {
    setObsFeedStatus(null)
    mixingLogger.error('Broadcast mix: OBS feeds could not be set up', {
      error: String(error),
    })
  }
  emitMixingEvent({ type: 'broadcast' })
}
