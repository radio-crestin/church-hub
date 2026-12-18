import type { SendCarries } from './sendCarries'

/** The channels whose signal a send carries: the channels on its socket, or its channel strip. */
export function channelsCarried(carries: SendCarries): number[] {
  if (carries.kind === 'socket' || carries.kind === 'aux-socket')
    return carries.channels
  if (carries.kind === 'channel') return [carries.channel]
  return []
}
