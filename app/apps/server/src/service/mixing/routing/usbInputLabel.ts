import { sendInputLabel } from './sendInputLabel'
import type { RoutingKind, RoutingSnapshot } from './types'
import { wingSendCarries } from './wing/wingSendCarries'
import { xairSendOf } from './xairSendOf'

/**
 * What USB channel `usb` carries, as a track's input. X32: input N (the card carries the input blocks in order).
 * X Air: read from the snapshot's send through its tap and the input patch ("In 14", "Ch 6"); without a snapshot
 * nothing says, so "USB N". Never `src + 1` as a channel.
 */
export function usbInputLabel(
  kind: RoutingKind,
  usb: number,
  snapshot?: RoutingSnapshot,
): string {
  if (kind === 'wing') {
    return snapshot ? wingSendCarries(snapshot, usb).input : `USB ${usb}`
  }
  if (kind === 'xair') {
    return snapshot ? sendInputLabel(xairSendOf(snapshot, usb)) : `USB ${usb}`
  }
  return `Ch ${usb}`
}
