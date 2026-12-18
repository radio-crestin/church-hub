import type { ChannelPlan } from '../types'

/** Channels whose input moved away and that nothing moved into: blanked and muted, so no source plays twice. */
export function freedChannels(channels: ChannelPlan[]): number[] {
  const used = new Set(channels.map((c) => c.channel))
  return channels
    .filter((c) => c.fromChannel !== c.channel && !used.has(c.fromChannel))
    .map((c) => c.fromChannel)
    .sort((a, b) => a - b)
}
