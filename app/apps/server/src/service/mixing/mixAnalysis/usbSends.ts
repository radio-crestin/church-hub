import { tapPoint } from './tapPoint'
import type { UsbSend } from './types'
import type { RoutingSnapshot } from '../routing/types'
import { usbSendCarries } from '../routing/usbSendCarries'
import { xairSendOf } from '../routing/xairSendOf'

/** A channel's label with its name: `Ch 3 "Pastor"`. */
function channelLabel(channel: number, names: Record<string, string>): string {
  const name = names[String(channel)]
  return name ? `Ch ${channel} "${name}"` : `Ch ${channel}`
}

/**
 * What USB sends 1..count carry as the routing stands, and where on the channel each takes it. X32 card outputs
 * carry input blocks: the socket, before any processing; a block that isn't a channel's (an output) is a mix.
 */
export function usbSends(
  snapshot: RoutingSnapshot,
  count: number,
  names: Record<string, string>,
): UsbSend[] {
  return Array.from({ length: count }, (_, i): UsbSend => {
    const usb = i + 1
    if (snapshot.kind !== 'xair') {
      const { input, channels } = usbSendCarries(snapshot, usb)
      const channel = channels[0]
      return channel === undefined
        ? { usb, label: input, point: /^OUT/i.test(input) ? 'mix' : 'unknown' }
        : { usb, label: channelLabel(channel, names), channel, point: 'socket' }
    }
    const carries = xairSendOf(snapshot, usb)
    switch (carries.kind) {
      case 'channel':
        return {
          usb,
          label: channelLabel(carries.channel, names),
          channel: carries.channel,
          point: tapPoint(carries.tap),
          tap: carries.tap,
        }
      case 'socket':
        return carries.channels[0] === undefined
          ? { usb, label: `In ${carries.input}`, point: 'socket', tap: 'AIN' }
          : {
              usb,
              label: channelLabel(carries.channels[0], names),
              channel: carries.channels[0],
              point: 'socket',
              tap: 'AIN',
            }
      case 'aux-socket':
        return {
          usb,
          label: `Aux in ${carries.side}`,
          point: 'socket',
          tap: 'AIN',
        }
      case 'aux-return':
        return {
          usb,
          label: `Aux return ${carries.side}`,
          channel: 17,
          point: tapPoint(carries.tap),
          tap: carries.tap,
        }
      case 'mix':
        return { usb, label: carries.label, point: 'mix' }
      case 'unknown':
        return { usb, label: `USB ${usb}`, point: 'unknown' }
    }
  })
}
