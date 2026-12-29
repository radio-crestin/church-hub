import type { RoutingSnapshot } from '../../routing/types'
import { USB_CHANNELS } from '../../routing/usbChannels'
import { wingAddress } from '../../routing/wing/wingRoutingAddresses'
import { sameWingSource, wingSourceAt } from '../../routing/wing/wingSource'
import type { MixSource } from '../types'

/** The WING USB send carrying this side of a mix now (highest first), and what keeps it there. */
export function wingCarrying(
  { values }: RoutingSnapshot,
  { group = '', source }: MixSource,
): { usb: number; requires: Record<string, string | number> } | null {
  for (let usb = USB_CHANNELS.wing; usb >= 1; usb--) {
    const at = wingAddress.send(usb)
    const carried = wingSourceAt(values, at)
    if (carried && sameWingSource(carried, { group, input: source })) {
      return { usb, requires: { [at.group]: group, [at.input]: source } }
    }
  }
  return null
}
