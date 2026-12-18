import { channelsOnUsb } from './channelsOnUsb'
import { describeUsbSends } from './describeUsbSends'
import { readRouting } from './readRouting'
import type { RoutingKind, UsbSendRow } from './types'
import { connectedSession } from '../console/consoleConnection'

export interface UsbRouting {
  mixerType: RoutingKind
  readAt: string
  /** Channels whose input is the computer (USB or the card) now. */
  channelsOnUsb: number[]
  /** What goes to the computer on each USB channel (X32: each card block). */
  usbSends: UsbSendRow[]
}

/** The connected console's USB routing: what it records and what it plays back. AI Mixing: usb_routing_get. */
export async function getUsbRouting(): Promise<UsbRouting> {
  const snapshot = await readRouting(connectedSession())
  return {
    mixerType: snapshot.kind,
    readAt: snapshot.readAt,
    channelsOnUsb: channelsOnUsb(snapshot),
    usbSends: describeUsbSends(snapshot),
  }
}
