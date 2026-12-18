import type { PlanBuilder } from './PlanBuilder'
import { capitalized, nameAddress, userNamed } from './stripNames'
import { planXairUsbReturn } from './planXairUsbReturn'
import { xairStripLabel } from '../../routing/xairStripLabel'

/**
 * The return strip (Ch 1-16, or 17 the aux return) plays its own USB return
 * number; an FX return (21-24) the pair the plan picked (`usb`). Says what it
 * played before, warns about other strips that hear the same USB channel,
 * and reports the strip as in use when it plays another USB return now.
 */
export function xairReturnRoute(
  plan: PlanBuilder,
  channel: number,
  what: string,
  usb = channel <= 16 ? channel : 17,
): { plays: number[]; occupied: string[] } {
  const snapshot = plan.snapshot
  const route = planXairUsbReturn(snapshot, channel, usb, 'plays')
  for (const change of route.changes)
    plan.want(change.address, change.value, `${change.purpose} (${what})`)
  Object.assign(plan.requires, route.requires)
  const strip = capitalized(xairStripLabel(channel))
  const name = snapshot.values[nameAddress('xair', channel)]
  const named = userNamed(name) ? ` "${name}"` : ''
  const usbText = (usbs: number[]) => `USB ${usbs.join('-')}`
  const occupied: string[] = []
  if (route.played) {
    const line = `${strip}${named} played ${usbText(route.played)}; it now plays ${usbText(route.plays)} (${what}). Removing the slot puts ${usbText(route.played)} back.`
    if (named || route.wasOn) plan.warnings.push(line)
    else plan.notes.push(line)
    if (route.wasOn) {
      occupied.push(
        `${strip}${named} plays ${usbText(route.played)} now (a playback, a test signal?): the slot would replace it.`,
      )
    }
  } else if (route.wasOn) {
    plan.warnings.push(
      `${strip} already plays ${usbText(route.plays)} (a playback, or another app?): the slot keeps it on USB.`,
    )
  }
  for (const listener of route.listeners) {
    plan.warnings.push(
      `${capitalized(listener.label)} also plays ${usbText(listener.plays)}: it would get ${what} too.`,
    )
  }
  return { plays: route.plays, occupied }
}
