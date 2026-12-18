import {
  type XairPatch,
  xairChannelsOnSocket,
  xairTapIsSocket,
  xairUsbSourceLabel,
} from '@church-hub/mixer-osc'

import { knowsXairPatch } from './knowsXairPatch'
import type { SendCarries } from './sendCarries'
import { xairPlaysUsb } from './xairPlaysUsb'
import { xairReturnAddress } from './xairReturnAddress'
import type { RoutingSnapshot } from '../types'

/** What a USB send with this source and tap carries, through the patch (and, given `returns`, the return switches). */
export function xairSendCarries(
  src: string | number | undefined,
  pos: string | number | undefined,
  patch: XairPatch = new Map(),
  returns?: RoutingSnapshot,
): SendCarries {
  const n = Number(src)
  if (src === undefined || src === '' || !Number.isInteger(n) || n < 0)
    return { kind: 'unknown' }
  if (n > 17) return { kind: 'mix', src: n, label: xairUsbSourceLabel(n) }
  const side = n === 16 ? 'L' : 'R'
  if (xairTapIsSocket(pos ?? 'AIN')) {
    const channels = xairChannelsOnSocket(patch, n)
    if (n > 15) return { kind: 'aux-socket', src: n, side, channels }
    return {
      kind: 'socket',
      src: n,
      input: n + 1,
      channels,
      patchKnown: knowsXairPatch(patch),
    }
  }
  const tap = String(pos)
  if (n > 15) return { kind: 'aux-return', src: n, side, tap }
  const channel = n + 1
  const index = patch.get(channel)
  const usbReturn =
    returns && returns.values[xairReturnAddress(channel)] === 'ON'
      ? xairPlaysUsb(returns, channel)[0]
      : undefined
  return {
    kind: 'channel',
    src: n,
    channel,
    tap,
    ...(index !== undefined && index <= 15 && { input: index + 1 }),
    ...(usbReturn !== undefined && { usbReturn }),
  }
}
