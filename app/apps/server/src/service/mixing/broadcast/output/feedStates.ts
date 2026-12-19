import { obsFeedFailover } from './obsFeedFailover'
import { syncRelayFeed } from './syncRelayFeed'
import { emitMixingEvent } from '../../mixingEvents'
import type { FeedStatus } from '../types'

const feeds = new Map<FeedStatus['id'], FeedStatus>()

/** The output's feeds as the engine last reported them. */
export const feedStates = (): FeedStatus[] => [...feeds.values()]

/** A feed's state from `broadcast.state`; when it changed, OBS may fail over, the relay may take or drop it, and the pages hear of it. */
export function feedChanged(feed: FeedStatus): void {
  const before = feeds.get(feed.id)
  feeds.set(feed.id, feed)
  if (before?.state === feed.state) return
  obsFeedFailover(feed, before)
  syncRelayFeed()
  emitMixingEvent({ type: 'broadcast' })
}

/** The mix stopped: its feeds went with it. */
export function feedsGone(): void {
  feeds.clear()
  syncRelayFeed()
}
