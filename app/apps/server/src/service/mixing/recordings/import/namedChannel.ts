import type { ChannelNames } from '../../routing/types'

/** "Ch 11 'Pastor'", or "Ch 11" when unnamed. */
export function namedChannel(channel: number, names?: ChannelNames): string {
  const name = names?.[channel]
  return name ? `Ch ${channel} '${name}'` : `Ch ${channel}`
}
