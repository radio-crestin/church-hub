import {
  type XairPatch,
  xairChannelsOnSocket,
  xairTapIsSocket,
  xairUsbSourceLabel,
} from '@church-hub/mixer-osc'

import type { RoutingSnapshot, SendCarries } from './types'
import { xairAddress } from './xairAddresses'
import { xairPlaysUsb } from './xairPlaysUsb'

/**
 * What one X Air USB send carries, from its source and tap through the patch: the one place that turns `src` into a
 * socket or a channel (never `src + 1` elsewhere). `returns`: the snapshot, so a channel playing its USB return says so.
 */
export function xairSendCarries(
  src: string | number | undefined,
  pos: string | number | undefined,
  patch: XairPatch = new Map(),
  returns?: RoutingSnapshot,
): SendCarries {
  const n = Number(src)
  if (src === undefined || src === '' || !Number.isInteger(n) || n < 0) {
    return { kind: 'unknown' }
  }
  if (n > 17) return { kind: 'mix', src: n, label: xairUsbSourceLabel(n) }
  const side = n === 16 ? 'L' : 'R'
  if (xairTapIsSocket(pos ?? 'AIN')) {
    const channels = xairChannelsOnSocket(patch, n)
    if (n > 15) return { kind: 'aux-socket', src: n, side, channels }
    const patchKnown = [...patch.values()].some((index) => index !== undefined)
    return { kind: 'socket', src: n, input: n + 1, channels, patchKnown }
  }
  const tap = String(pos)
  if (n > 15) return { kind: 'aux-return', src: n, side, tap }
  const channel = n + 1
  const index = patch.get(channel)
  const usbReturn =
    returns?.values[xairAddress.returnSwitch(channel)] === 'ON'
      ? xairPlaysUsb(returns, channel)[0]
      : undefined
  return {
    kind: 'channel',
    src: n,
    channel,
    tap,
    ...(index !== undefined && index <= 15 && { input: index + 1 }),
    ...(index !== undefined &&
      index > 15 &&
      index <= 17 && { aux: index === 16 ? ('L' as const) : ('R' as const) }),
    ...(index !== undefined && index > 17 && { off: true }),
    ...(usbReturn !== undefined && { usbReturn }),
  }
}
