import type { RoutingSnapshot } from './types'
import { xairAddress } from './xairAddresses'
import { xairPlaysUsb } from './xairPlaysUsb'
import { XAIR_USB_RETURN_STRIPS } from './xairStrips'
import { namedText } from '../planText/namedText'
import type { PlanText } from '../planText/planText'
import { stripText } from '../planText/stripText'

export interface UsbReturnListener {
  /** 1-16, 17 the aux return, 21-24 FX returns 1-4. */
  channel: number
  /** `Ch 14 "Vox"`, `FX return 2 "Host Plate"` */
  label: PlanText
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
    if (
      channel === except ||
      snapshot.values[xairAddress.returnSwitch(channel)] !== 'ON'
    )
      continue
    const plays = xairPlaysUsb(snapshot, channel)
    if (!plays.some((u) => usbs.includes(u))) continue
    const name = snapshot.values[xairAddress.name(channel)]
    listeners.push({
      channel,
      label: namedText(stripText('xair', channel), name),
      plays,
    })
  }
  return listeners
}
