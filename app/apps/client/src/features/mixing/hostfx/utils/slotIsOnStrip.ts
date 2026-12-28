import type { StripTarget } from '../../types'
import type { HostFxRequest } from '../types'

/** Whether a slot changes this strip's sound: the channel that goes through it, the bus or effects send that feeds it, or where it comes back. */
export function slotIsOnStrip(
  { channel, bus, fxSend, returnTo, stereo }: HostFxRequest,
  strip: StripTarget,
): boolean {
  switch (strip.kind) {
    case 'channel':
      return (
        channel === strip.number ||
        returnTo === strip.number ||
        (stereo === true && returnTo === strip.number - 1)
      )
    case 'bus':
      return bus === strip.number
    case 'fxsend':
      return fxSend === strip.number
    case 'auxin':
      return returnTo === 'aux'
    case 'fxreturn':
      return typeof returnTo === 'object' && returnTo.number === strip.number
    default:
      return false
  }
}

/** The strips a new slot can start from: a channel goes through it, a bus or an effects send feeds it. */
export const canFeedSlot = (strip: StripTarget) =>
  strip.kind === 'channel' || strip.kind === 'bus' || strip.kind === 'fxsend'
