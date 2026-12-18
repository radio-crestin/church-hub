import { trackChannels } from './trackChannels'
import { socketCarried } from '../socketCarried'
import type { RecordSource, SendCarries } from '../types'

/** What a send counts as recording: channels, or sockets when recording sockets. On an unknown patch, socket N counts as Ch N. */
export function trackCovers(
  carries: SendCarries,
  source: RecordSource,
  patchKnown: boolean,
): number[] {
  const side = (s: 'L' | 'R') => (s === 'L' ? 17 : 18)
  if (source === 'sockets') {
    if (carries.kind === 'socket') return [carries.input]
    if (carries.kind === 'aux-socket' || carries.kind === 'aux-return')
      return [side(carries.side)]
    if (carries.kind === 'channel') {
      const socket = socketCarried(carries)
      if (socket !== undefined) return [socket]
      return carries.aux && carries.usbReturn === undefined
        ? [side(carries.aux)]
        : []
    }
    return []
  }
  if (carries.kind === 'socket' && !patchKnown) return [carries.input]
  return trackChannels(carries, patchKnown)
}
