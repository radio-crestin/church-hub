import type { SendCarries } from './types'

/** The analog socket an X Air send carries (1-16), straight (AIN) or through the channel it taps; undefined otherwise. */
export function socketCarried(carries: SendCarries): number | undefined {
  if (carries.kind === 'socket') return carries.input
  if (carries.kind === 'channel' && carries.usbReturn === undefined) {
    return carries.input
  }
  return undefined
}
