import {
  XAIR_CH_RTNSRC_VALUES,
  XAIR_RTN_RTNSRC_VALUES,
} from '@church-hub/mixer-osc'

import { MixingInputError } from '../../console/mixingErrors'
import { type PlanText, text } from '../../planText/planText'
import { stripText } from '../../planText/stripText'
import { usbText } from '../../planText/usbText'
import type { RoutingSnapshot } from '../../routing/types'
import { usbOfReturnSource } from '../../routing/usbOfReturnSource'
import {
  type UsbReturnListener,
  usbReturnListeners,
} from '../../routing/usbReturnListeners'
import { xairAddress } from '../../routing/xairAddresses'
import { xairFxReturnOf } from '../../routing/xairFxReturnOf'
import type { RoutingChange } from '../types'

export interface UsbReturnPlan {
  /** rtnsrc (when it changes), then rtnsw ON. */
  changes: RoutingChange[]
  requires: Record<string, string | number>
  /** The USB channels the strip will play. */
  plays: number[]
  /** What it played before, when that differs. */
  played?: number[]
  /** Was the strip already on its USB return. */
  wasOn: boolean
  /** Other strips with their return switch on that play one of `plays`. */
  listeners: UsbReturnListener[]
}

/**
 * "This strip plays USB return `usb`" on X Air: a channel (any of USB 1-18),
 * the aux return (17) or FX return N (20 + N), the returns a pair starting at
 * odd `usb`. Points rtnsrc there in the form the snapshot holds it (index or
 * token), then switches rtnsw ON, so nothing assumes channel N plays USB N.
 */
export function planXairUsbReturn(
  snapshot: RoutingSnapshot,
  channel: number,
  usb: number,
): UsbReturnPlan {
  const aux = channel > 16
  const fxReturn = xairFxReturnOf(channel)
  const valid = aux
    ? Number.isInteger(usb) && usb % 2 === 1 && usb >= 1 && usb <= 17
    : Number.isInteger(usb) && usb >= 1 && usb <= 18
  if (!valid) {
    throw new MixingInputError(
      aux
        ? `${fxReturn !== undefined ? `FX return ${fxReturn}` : 'The aux return'} plays a pair of USB channels: give the odd one, 1-17.`
        : 'X Air channels play USB 1-18.',
    )
  }
  const strip = fxReturn !== undefined ? channel : aux ? 17 : channel
  const sourceAddress = xairAddress.returnSource(strip)
  const switchAddress = xairAddress.returnSwitch(strip)
  const changes: RoutingChange[] = []
  const requires: Record<string, string | number> = {}
  const plays = aux ? [usb, usb + 1] : [usb]
  const what = stripText('xair', strip)
  const usbs = usbText(plays)
  const want = (address: string, value: string | number, why: PlanText) => {
    requires[address] = value
    const from = snapshot.values[address]
    if (from !== undefined && String(from) === String(value)) return
    changes.push({ address, value, from: from ?? null, purpose: why })
  }
  const now = snapshot.values[sourceAddress]
  const nowUsb = usbOfReturnSource(strip, now)
  // A snapshot without rtnsrc can't say; the console then plays its own number.
  if (now !== undefined) {
    const index = aux ? (usb - 1) / 2 : usb - 1
    const token = (aux ? XAIR_RTN_RTNSRC_VALUES : XAIR_CH_RTNSRC_VALUES)[index]
    const value = typeof now === 'number' ? index : (token as string)
    want(sourceAddress, value, text('purpose.plays', { what, usb: usbs }))
  }
  const wasOn = snapshot.values[switchAddress] === 'ON'
  want(switchAddress, 'ON', text('purpose.playsUsbReturn', { what, usb: usbs }))
  const played =
    nowUsb !== undefined && nowUsb !== usb
      ? aux
        ? [nowUsb, nowUsb + 1]
        : [nowUsb]
      : undefined
  return {
    changes,
    requires,
    plays,
    ...(played && { played }),
    wasOn,
    listeners: usbReturnListeners(snapshot, plays, strip),
  }
}
