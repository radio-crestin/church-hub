import { ensureObsFeeds } from './ensureObsFeeds'
import { mixIsHeard } from './mixIsHeard'
import { obsFeedStatus, setObsFeedStatus } from './obsFeedStatus'
import { removeObsFeeds } from './removeObsFeeds'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { obsRequester } from '../../obs/obsRequester'
import { mixFeedHeard } from '../../obs/sound/mixFeedHeard'
import { mixLeavesObs } from '../../obs/sound/mixLeavesObs'
import { readBroadcast } from '../store/readBroadcast'

/**
 * Brings OBS in line with the broadcast mix's output: its feeds made and in every scene while the mix is enabled
 * with OBS as its target, removed otherwise (what OBS played before it shown again first: mixLeavesObs). Runs on
 * start, on a target change, when OBS connects and when its scenes change; OBS not connected: nothing to do until it
 * is. A failure is logged and shown in the output status, never thrown.
 */
export async function syncObsFeeds(): Promise<void> {
  if (!obsConnection.isConnected()) {
    setObsFeedStatus(null)
    emitMixingEvent({ type: 'broadcast' })
    return
  }
  const { config, live } = readBroadcast()
  const { output } = config
  const obs = obsRequester()
  try {
    if (live.enabled && output.target === 'obs' && output.port !== 0) {
      setObsFeedStatus(
        await ensureObsFeeds(
          obs,
          output.port,
          obsFeedStatus()?.failedOver ?? false,
        ),
      )
      // OBS may have read the mix since before Church Hub reached it: nothing else tells then.
      if (mixIsHeard()) await mixFeedHeard()
    } else {
      await mixLeavesObs()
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
