import type { RoutingSnapshot } from './types'
import { usbOfReturnSource } from './usbOfReturnSource'
import { xairAddress } from './xairAddresses'
import { xairFxReturnOf } from './xairFxReturnOf'

/**
 * The USB channels an X Air strip plays when its return switch is on: [U] for Ch 1-16, [U, U + 1] for the aux return
 * (17) and the FX returns (21-24). Unread, the console's default: its own number, USB 17-18 or USB 1-2.
 */
export function xairPlaysUsb(
  snapshot: RoutingSnapshot,
  strip: number,
): number[] {
  const fallback =
    strip <= 16 ? strip : xairFxReturnOf(strip) !== undefined ? 1 : 17
  const usb =
    usbOfReturnSource(
      strip,
      snapshot.values[xairAddress.returnSource(strip)],
    ) ?? fallback
  return strip <= 16 ? [usb] : [usb, usb + 1]
}
