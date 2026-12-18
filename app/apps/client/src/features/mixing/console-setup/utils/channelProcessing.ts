import type { ChannelPlan } from '../types'

/** "HPF 100 Hz · Gate · Comp 3:1", the starting processing in a few words. */
export function channelProcessing(channel: ChannelPlan): string {
  return [
    channel.hpf.on ? `HPF ${channel.hpf.hz} Hz` : null,
    channel.gate ? channel.gate.mode : null,
    channel.comp ? `Comp ${Number.parseFloat(channel.comp.ratio)}:1` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}
