import { syncRelayFeed } from './syncRelayFeed'
import { emitMixingEvent } from '../../mixingEvents'
import { soundJoined } from '../../obs/hold/watchSounds'
import { mixFeedHeard } from '../../obs/sound/mixFeedHeard'
import { readBroadcast } from '../store/readBroadcast'
import type { FeedStatus } from '../types'

const toObs = () => readBroadcast().config.output.target === 'obs'

let feed: FeedStatus | null = null

/** The output's feed as the engine last reported it; none while the mix is stopped or goes nowhere. */
export const feedStates = (): FeedStatus[] => (feed ? [feed] : [])

/** The feed's state from `broadcast.state`; when it changed, the relay may take or drop it, and the pages hear of it. */
export function feedChanged(next: Omit<FeedStatus, 'id'>): void {
  const before = feed
  feed = { id: 'mix', ...next }
  if (before?.state === feed.state) return
  if (feed.state === 'connected') {
    if (toObs()) void mixFeedHeard()
    soundJoined()
  }
  syncRelayFeed()
  emitMixingEvent({ type: 'broadcast' })
}

/** The mix stopped: its feed went with it. */
export function feedsGone(): void {
  feed = null
  syncRelayFeed()
}
