import type { PlanBuilder } from './PlanBuilder'
import { planXairUsbReturn } from './planXairUsbReturn'
import { nameAddress } from './stripNames'
import { namedText } from '../../planText/namedText'
import { type PlanText, text } from '../../planText/planText'
import { stripText } from '../../planText/stripText'
import { usbText } from '../../planText/usbText'

/**
 * The return strip (Ch 1-16, or 17 the aux return) plays its own USB return
 * number; an FX return (21-24) the pair the plan picked (`usb`). Says what it
 * played before, warns about other strips that hear the same USB channel,
 * and reports the strip as in use when it plays another USB return now.
 */
export function xairReturnRoute(
  plan: PlanBuilder,
  channel: number,
  what: PlanText,
  usb = channel <= 16 ? channel : 17,
): { plays: number[]; occupied: PlanText[] } {
  const snapshot = plan.snapshot
  const route = planXairUsbReturn(snapshot, channel, usb)
  for (const change of route.changes)
    plan.want(
      change.address,
      change.value,
      text('purpose.for', { purpose: change.purpose, what }),
    )
  Object.assign(plan.requires, route.requires)
  const name = snapshot.values[nameAddress('xair', channel)]
  const bare = stripText('xair', channel)
  const strip = namedText(bare, name)
  const occupied: PlanText[] = []
  if (route.played) {
    const line = text('note.returnMoved', {
      strip,
      played: usbText(route.played),
      plays: usbText(route.plays),
      what,
    })
    if (strip !== bare || route.wasOn) plan.warnings.push(line)
    else plan.notes.push(line)
    if (route.wasOn) {
      occupied.push(
        text('occupied.returnPlays', { strip, usb: usbText(route.played) }),
      )
    }
  } else if (route.wasOn) {
    plan.warnings.push(
      text('warning.alreadyPlays', { strip: bare, usb: usbText(route.plays) }),
    )
  }
  for (const listener of route.listeners) {
    plan.warnings.push(
      text('warning.alsoPlays', {
        strip: listener.label,
        usb: usbText(listener.plays),
        what,
      }),
    )
  }
  return { plays: route.plays, occupied }
}
