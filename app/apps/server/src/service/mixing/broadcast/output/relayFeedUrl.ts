import { feedStates } from './feedStates'
import { srtCallerUrl } from './srtCallerUrl'
import { readBroadcast } from '../store/readBroadcast'

/** Whether the output goes to Church Hub's own relay (its stream engine). */
export function relayTargeted(): boolean {
  const { config, live } = readBroadcast()
  return live.enabled && config.output.target === 'relay'
}

/** Where the relay reads the broadcast mix from; null while the output is not the relay's or its mix feed is down. */
export function relayFeedUrl(): string | null {
  if (!relayTargeted()) return null
  const mix = feedStates().find((feed) => feed.id === 'mix')
  const up = mix?.state === 'listening' || mix?.state === 'connected'
  return up ? srtCallerUrl(mix.port) : null
}
