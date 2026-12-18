import { namedChannel } from './namedChannel'
import type { UsbSource } from './types'
import { channelsCarried } from '../../routing/channelsCarried'
import type {
  ChannelNames,
  RoutingKind,
  RoutingSnapshot,
} from '../../routing/types'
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
    return {
      usb,
      channels: [usb],
      text: `USB ${usb} = ${namedChannel(usb, names)}`,
    }
  if (!snapshot || snapshot.kind !== 'xair') {
    return {
      usb,
      channels: [],
      text: `USB ${usb} (the console's routing wasn't read)`,
    }
  }
  const carries = xairSendOf(snapshot, usb)
  if (carries.kind === 'mix')
    return {
      usb,
      channels: [],
      mix: carries.label,
      text: `USB ${usb} = ${carries.label}`,
    }
  if (carries.kind === 'unknown') {
    return {
      usb,
      channels: [],
      text: `USB ${usb} (the console didn't say what it sends there)`,
    }
  }
  if (carries.kind === 'aux-return') {
    return {
      usb,
      channels: [17],
      text: `USB ${usb} = Aux return ${carries.side}`,
    }
  }
  const channels = channelsCarried(carries)
  const strips = channels.map((c) => namedChannel(c, names)).join(', ')
  if (carries.kind === 'socket') {
    return {
      usb,
      channels,
      text: `USB ${usb} = In ${carries.input}${channels.length ? ` → ${strips}` : ' (no channel takes it)'}`,
    }
  }
  if (carries.kind === 'aux-socket') {
    return {
      usb,
      channels,
      text: `USB ${usb} = Aux in ${carries.side}${channels.length ? ` → ${strips}` : ''}`,
    }
  }
  return { usb, channels, text: `USB ${usb} = ${strips}` }
}
