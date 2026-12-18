import {
  XAIR_CH_RTNSRC_VALUES,
  XAIR_RTN_RTNSRC_VALUES,
} from '@church-hub/mixer-osc'

import type { RoutingChange, RoutingSnapshot } from './types'
import { usbOfReturnSource } from './usbOfReturnSource'
import {
  type UsbReturnListener,
  usbReturnListeners,
} from './usbReturnListeners'
import { xairAddress } from './xairAddresses'
import { xairFxReturnOf } from './xairFxReturnOf'
import { MixingInputError } from '../console/mixingErrors'
import { type PlanText, text } from '../planText/planText'
import { stripText } from '../planText/stripText'
import { usbText } from '../planText/usbText'

export interface UsbReturnPlan {
  /** rtnsrc (when it changes), then rtnsw ON. */
  changes: RoutingChange[]
  /** The USB channels the strip will play: [usb], or [usb, usb + 1] for a return. */
  plays: number[]
  /** What it played before, when rtnsrc pointed elsewhere. */
  played?: number[]
  /** Every other strip with its return switch on that plays one of `plays`: it hears the same USB channel. */
  listeners: UsbReturnListener[]
}

/**
 * "This X Air strip plays USB return `usb`": Ch 1-16 (any of USB 1-18), the aux return (17) or an FX return
 * (21-24), the returns a pair starting at an odd `usb`. Points rtnsrc there, then switches rtnsw ON, so nothing
 * assumes channel N plays USB N.
 */
export function planXairUsbReturn(
  snapshot: RoutingSnapshot,
  channel: number,
  usb: number,
): UsbReturnPlan {
  const pair = channel > 16
  const fxReturn = xairFxReturnOf(channel)
  const valid = pair
    ? Number.isInteger(usb) && usb % 2 === 1 && usb >= 1 && usb <= 17
    : Number.isInteger(usb) && usb >= 1 && usb <= 18
  if (!valid) {
    throw new MixingInputError(
      pair
        ? `${fxReturn !== undefined ? `FX return ${fxReturn}` : 'The aux return'} plays a pair of USB channels: give the odd one, 1-17`
        : 'X Air channels play USB 1-18',
    )
  }
  const strip = fxReturn !== undefined ? channel : pair ? 17 : channel
  const sourceAddress = xairAddress.returnSource(strip)
  const switchAddress = xairAddress.returnSwitch(strip)
  const changes: RoutingChange[] = []
  const plays = pair ? [usb, usb + 1] : [usb]
  const what = stripText('xair', strip)
  const usbs = usbText(plays)
  const want = (address: string, value: string, purpose: PlanText) => {
    const from = snapshot.values[address]
    if (from !== undefined && String(from) === value) return
    changes.push({
      address,
      value,
      ...(from !== undefined && { from }),
      purpose,
    })
  }
  const now = snapshot.values[sourceAddress]
  const nowUsb = usbOfReturnSource(strip, now)
  // A snapshot without rtnsrc can't say: the console then plays its own number unless told.
  if (now !== undefined) {
    const token = pair
      ? XAIR_RTN_RTNSRC_VALUES[(usb - 1) / 2]
      : XAIR_CH_RTNSRC_VALUES[usb - 1]
    want(
      sourceAddress,
      token as string,
      text('purpose.plays', { what, usb: usbs }),
    )
  }
  want(switchAddress, 'ON', text('purpose.playsUsbReturn', { what, usb: usbs }))
  const played =
    nowUsb !== undefined && nowUsb !== usb
      ? pair
        ? [nowUsb, nowUsb + 1]
        : [nowUsb]
      : undefined
  return {
    changes,
    plays,
    ...(played && { played }),
    listeners: usbReturnListeners(snapshot, plays, strip),
  }
}
