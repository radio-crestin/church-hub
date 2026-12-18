import { compactList } from '../../routing/compactList'

/** "Ch 5", "Channels 15-16" */
export function compactChannels(channels: number[]): string {
  return channels.length > 1
    ? `Channels ${compactList(channels)}`
    : `Ch ${channels[0]}`
}
