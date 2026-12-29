import { broadcastRun } from './broadcastRun'
import type { SlotClaim } from '../../hostfx/types'
import { text } from '../../planText/planText'
import type { RoutingSnapshot } from '../../routing/types'
import { USB_CHANNELS } from '../../routing/usbChannels'
import { usbSendAddresses } from '../../routing/usbSendAddresses'
import { readBroadcast } from '../store/readBroadcast'

/** The running virtual mixer's hold on the USB sends its channels come in on, as they are now; null while it is off. */
export function broadcastClaim(snapshot: RoutingSnapshot): SlotClaim | null {
  if (!broadcastRun().running) return null
  const { config } = readBroadcast()
  const sends = [...new Set(config.channels.map((c) => c.source))]
  const addresses = sends.flatMap((usb) =>
    usb <= USB_CHANNELS[snapshot.kind]
      ? usbSendAddresses(snapshot.kind, usb)
      : [],
  )
  return {
    slotId: 'broadcast',
    name: 'the virtual mixer',
    holder: text('label.virtualMixer'),
    requires: Object.fromEntries(
      addresses.flatMap((address) => {
        const value = snapshot.values[address]
        return value === undefined ? [] : [[address, value]]
      }),
    ),
    engine: { inputs: sends, outputs: [], passthrough: [] },
  }
}
