import type { SendCarries } from '../types'

/** The channels whose signal a send carries (17-18 the aux return L/R); a socket on an unknown patch: none known. */
export function trackChannels(
  carries: SendCarries,
  patchKnown: boolean,
): number[] {
  switch (carries.kind) {
    case 'socket':
      return patchKnown ? carries.channels : []
    case 'aux-socket':
      return [carries.side === 'L' ? 17 : 18, ...carries.channels]
    case 'channel':
      return [carries.channel]
    case 'aux-return':
      return [carries.side === 'L' ? 17 : 18]
    default:
      return []
  }
}
