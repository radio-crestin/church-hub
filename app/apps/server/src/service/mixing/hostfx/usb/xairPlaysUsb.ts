import { usbOfReturnSource } from './usbOfReturnSource'
import { xairFxReturnOf } from './xairFxReturnOf'
import { xairReturnSourceAddress } from './xairReturnSourceAddress'
import type { RoutingSnapshot } from '../types'

/**
 * The USB channels a strip plays when its return switch is on: [U] for a
 * channel, [U, U + 1] for the aux and FX returns. Unread: the X Air's default.
 */
export function xairPlaysUsb(snapshot: RoutingSnapshot, strip: number): number[] {
  const fallback =
    strip <= 16 ? strip : xairFxReturnOf(strip) !== undefined ? 1 : 17
  const usb =
    usbOfReturnSource(strip, snapshot.values[xairReturnSourceAddress(strip)]) ??
    fallback
  return strip <= 16 ? [usb] : [usb, usb + 1]
}
