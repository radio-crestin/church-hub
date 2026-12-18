import type { RoutingSnapshot } from './types'
import { xairAddress } from './xairAddresses'
import { xairPlaysUsb } from './xairPlaysUsb'
import { xairStripLabel } from './xairStripLabel'
import { XAIR_USB_RETURN_STRIPS } from './xairStrips'

export interface UsbReturnListener {
  /** 1-16, 17 the aux return, 21-24 FX returns 1-4. */
  strip: number
  /** "Ch 14 'Vox'", "the aux return 'Phone'", "FX return 2 'Plate'" */
  label: string
  /** The USB channels it plays. */
  plays: number[]
}

/** Every X Air strip with its USB return switch on that plays one of `usbs`, except `except`. */
export function usbReturnListeners(
  snapshot: RoutingSnapshot,
  usbs: number[],
  except?: number,
): UsbReturnListener[] {
  return XAIR_USB_RETURN_STRIPS.flatMap((strip) => {
    if (strip === except) return []
    if (snapshot.values[xairAddress.returnSwitch(strip)] !== 'ON') return []
    const plays = xairPlaysUsb(snapshot, strip)
    if (!plays.some((usb) => usbs.includes(usb))) return []
    const name = snapshot.values[xairAddress.name(strip)]
    return [
      {
        strip,
        label: `${xairStripLabel(strip)}${name ? ` '${name}'` : ''}`,
        plays,
      },
    ]
  })
}
