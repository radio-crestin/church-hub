import { xairPlaysUsb } from './xairPlaysUsb'
import { xairReturnAddress } from './xairReturnAddress'
import { xairStripLabel } from './xairStripLabel'
import { xairStripNameAddress } from './xairStripNameAddress'
import { XAIR_USB_RETURN_STRIPS } from './xairUsbReturnStrips'
import type { RoutingSnapshot } from '../types'

export interface UsbReturnListener {
  /** 1-16, 17 the aux return, 21-24 FX returns 1-4. */
  channel: number
  /** "Ch 14 'Vox'", "FX return 2 'Host Plate'" */
  label: string
  plays: number[]
}

/** Every X Air strip with its return switch on that plays one of `usbs`, except `except`. */
export function usbReturnListeners(
  snapshot: RoutingSnapshot,
  usbs: number[],
  except?: number,
): UsbReturnListener[] {
  const listeners: UsbReturnListener[] = []
  for (const channel of XAIR_USB_RETURN_STRIPS) {
    if (channel === except || snapshot.values[xairReturnAddress(channel)] !== 'ON')
      continue
    const plays = xairPlaysUsb(snapshot, channel)
    if (!plays.some((u) => usbs.includes(u))) continue
    const name = snapshot.values[xairStripNameAddress(channel)]
    listeners.push({
      channel,
      label: `${xairStripLabel(channel)}${name ? ` '${name}'` : ''}`,
      plays,
    })
  }
  return listeners
}
