import { CARD_ROUTING_BLOCKS } from '@church-hub/mixer-osc'

import { blockChannels } from './blockChannels'
import { blockOf } from './blockOf'
import { channelsCarried } from './channelsCarried'
import type { RoutingSnapshot, SendCarries } from './types'
import { x32InputSet } from './x32InputSet'
import { xairSendOf } from './xairSendOf'

/** What a send carries, short: "In 14", "Ch 6" (its socket unknown, or it plays a USB return), "Aux in L", "Main L". */
function sendInputLabel(carries: SendCarries): string {
  switch (carries.kind) {
    case 'socket':
      return `In ${carries.input}`
    case 'aux-socket':
      return `Aux in ${carries.side}`
    case 'aux-return':
      return `Aux return ${carries.side}`
    case 'channel':
      return carries.input !== undefined && carries.usbReturn === undefined
        ? `In ${carries.input}`
        : `Ch ${carries.channel}`
    case 'mix':
      return carries.label
    case 'unknown':
      return 'unknown'
  }
}

/**
 * What USB channel `usb` (X32: card output) carries as the routing stands, and the channels that take it. X32: the
 * card block's source block (CARD/17-24 = "AN9-16") at the output's offset in it, and the input blocks that take the
 * same source; a source no channel takes is named as it is ("AN13", "OUT5").
 */
export function usbSendCarries(
  snapshot: RoutingSnapshot,
  usb: number,
): { input: string; channels: number[] } {
  if (snapshot.kind === 'xair') {
    const carries = xairSendOf(snapshot, usb)
    return {
      input: sendInputLabel(carries),
      channels: channelsCarried(carries),
    }
  }
  const block = blockOf(usb)
  const offset = usb - (blockChannels(block)[0] ?? usb)
  const source = String(snapshot.values[`/config/routing/CARD/${block}`] ?? '')
  const set = x32InputSet(snapshot)
  const channels = source
    ? CARD_ROUTING_BLOCKS.filter(
        (b) => snapshot.values[`/config/routing/${set}/${b}`] === source,
      ).map((b) => (blockChannels(b)[0] ?? 0) + offset)
    : []
  if (channels[0] !== undefined) return { input: `Ch ${channels[0]}`, channels }
  const named = /^(\D+)(\d+)-\d+$/.exec(source)
  return {
    input: named ? `${named[1]}${Number(named[2]) + offset}` : `USB ${usb}`,
    channels,
  }
}
