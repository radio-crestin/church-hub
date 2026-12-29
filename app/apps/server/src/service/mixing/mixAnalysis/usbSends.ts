import { channelLabel } from './channelLabel'
import { tapPoint } from './tapPoint'
import type { UsbSend } from './types'
import type { RoutingSnapshot } from '../routing/types'
import { usbSendCarries } from '../routing/usbSendCarries'
import { wingSendCarries } from '../routing/wing/wingSendCarries'
import { isWingMix } from '../routing/wing/wingSource'
import { wingStripTapAt } from '../routing/wing/wingUserSignals'
import { xairSendOf } from '../routing/xairSendOf'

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
    if (snapshot.kind === 'wing') return wingUsbSend(snapshot, usb, names)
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

/** A WING's send: a channel's input as it comes in, a channel before or after its fader (by a user signal), or a mix. */
function wingUsbSend(
  snapshot: RoutingSnapshot,
  usb: number,
  names: Record<string, string>,
): UsbSend {
  const { source, input, channels } = wingSendCarries(snapshot, usb)
  if (!source) return { usb, label: input, point: 'unknown' }
  const strip =
    source.group === 'USR'
      ? wingStripTapAt(snapshot.values, source.input)
      : null
  if (strip?.kind === 'CH') {
    return {
      usb,
      label: channelLabel(strip.number, names),
      channel: strip.number,
      point: strip.tap === 'PRE' ? 'pre-fader' : 'post-fader',
      tap: strip.tap,
    }
  }
  if (isWingMix(source)) return { usb, label: input, point: 'mix' }
  const channel = channels[0]
  return channel === undefined
    ? { usb, label: input, point: 'socket' }
    : { usb, label: channelLabel(channel, names), channel, point: 'socket' }
}
