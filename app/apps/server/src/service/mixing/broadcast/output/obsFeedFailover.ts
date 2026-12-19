import { feedStates } from './feedStates'
import { obsFeedStatus } from './obsFeedStatus'
import { swapObsFeeds } from './swapObsFeeds'
import { readBroadcast } from '../store/readBroadcast'
import type { FeedStatus } from '../types'

/** The mix feed must have been connected this long before OBS goes back to it. */
const STEADY_MS = 3_000

let backTimer: ReturnType<typeof setTimeout> | undefined

function goBackWhenSteady(): void {
  clearTimeout(backTimer)
  backTimer = setTimeout(() => {
    backTimer = undefined
    const mix = feedStates().find((feed) => feed.id === 'mix')
    if (mix?.state !== 'connected' || readBroadcast().live.onAir !== 'mix')
      return
    void swapObsFeeds(false, 'the mix feed is back')
  }, STEADY_MS)
  backTimer.unref?.()
}

/**
 * Tier 2 of the output's failover, in OBS: the mix feed went down after it had been connected → OBS plays the backup
 * input; it comes back once the mix feed has been connected 3 s, unless the backup was chosen by hand. Only while the
 * output goes to OBS.
 */
export function obsFeedFailover(
  feed: FeedStatus,
  before: FeedStatus | undefined,
): void {
  if (feed.id !== 'mix' || readBroadcast().config.output.target !== 'obs')
    return
  if (feed.state === 'down' && before?.state === 'connected') {
    clearTimeout(backTimer)
    void swapObsFeeds(true, 'the mix feed went down')
  } else if (feed.state === 'connected' && obsFeedStatus()?.failedOver) {
    goBackWhenSteady()
  }
}
