import { namedChannel } from './namedChannel'
import type { UsbSource } from './types'
import { text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { channelsCarried } from '../../routing/channelsCarried'
import type {
  ChannelNames,
  RoutingKind,
  RoutingSnapshot,
} from '../../routing/types'
import { wingSendCarries } from '../../routing/wing/wingSendCarries'
import { isWingMix } from '../../routing/wing/wingSource'
import { xairSendOf } from '../../routing/xairSendOf'

/**
 * What USB channel `usb` carries, for a DAW track recorded from the console's USB audio ("In 5" = USB 5), so the
 * import proposes the channel the track holds, not "track N = channel N". X Air: its send through the snapshot's tap
 * and patch (unknown without a snapshot). X32: the card carries the input channels in order, so USB N is Ch N.
 */
export function usbSource(
  kind: RoutingKind,
  usb: number,
  snapshot: RoutingSnapshot | null,
  names: ChannelNames,
): UsbSource {
  if (kind === 'x32')
    return { usb, channels: [usb], what: rawText(namedChannel(usb, names)) }
  if (snapshot?.kind === 'wing') {
    const { source, input, channels } = wingSendCarries(snapshot, usb)
    if (!source) return { usb, channels: [], what: text('import.sendNotSaid') }
    const strips = channels.map((c) => namedChannel(c, names)).join(', ')
    return {
      usb,
      channels,
      ...(isWingMix(source) && { mix: input }),
      what: rawText(strips ? `${input} → ${strips}` : input),
    }
  }
  if (!snapshot || snapshot.kind !== 'xair') {
    return { usb, channels: [], what: text('import.routingNotRead') }
  }
  const carries = xairSendOf(snapshot, usb)
  if (carries.kind === 'mix')
    return {
      usb,
      channels: [],
      mix: carries.label,
      what: rawText(carries.label),
    }
  if (carries.kind === 'unknown') {
    return { usb, channels: [], what: text('import.sendNotSaid') }
  }
  if (carries.kind === 'aux-return') {
    return {
      usb,
      channels: [17],
      what: rawText(`Aux return ${carries.side}`),
    }
  }
  const channels = channelsCarried(carries)
  const strips = channels.map((c) => namedChannel(c, names)).join(', ')
  if (carries.kind === 'socket') {
    return {
      usb,
      channels,
      what: channels.length
        ? rawText(`In ${carries.input} → ${strips}`)
        : text('import.socketUnused', { socket: carries.input }),
    }
  }
  if (carries.kind === 'aux-socket') {
    return {
      usb,
      channels,
      what: rawText(
        `Aux in ${carries.side}${channels.length ? ` → ${strips}` : ''}`,
      ),
    }
  }
  return { usb, channels, what: rawText(strips) }
}
