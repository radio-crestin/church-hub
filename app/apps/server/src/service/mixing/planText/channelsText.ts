import { type PlanText, text } from './planText'
import { compactList } from '../routing/compactList'

/** "Ch 5", "Channels 15-16" */
export function channelsText(channels: number[]): PlanText {
  return channels.length > 1
    ? text('label.channels', { list: compactList(channels) })
    : text('label.ch', { n: channels[0] as number })
}
