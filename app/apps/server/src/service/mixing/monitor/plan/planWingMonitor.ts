import type { PlannedRouting } from './planXairMonitor'
import { PlanBuilder } from '../../hostfx/plan/PlanBuilder'
import type { PlanContext } from '../../hostfx/types'
import { text } from '../../planText/planText'
import { usbText } from '../../planText/usbText'
import { claimedAddresses } from '../../routing/claimedAddresses'
import type { RoutingSnapshot } from '../../routing/types'
import { USB_CHANNELS } from '../../routing/usbChannels'
import { wingAddress } from '../../routing/wing/wingRoutingAddresses'
import { wingSendCarries } from '../../routing/wing/wingSendCarries'
import { isWingMix } from '../../routing/wing/wingSource'
import type { MixSource } from '../types'

/**
 * The mix's WING USB sends, left then right: two free ones side by side, the highest first (free: nothing on them,
 * or an input no channel takes), never one somebody holds; `usbSend` names the first. No free pair: needsChoice,
 * nothing changes.
 */
export function planWingMonitor(
  snapshot: RoutingSnapshot,
  sources: MixSource[],
  usbSend: number | undefined,
  context: PlanContext,
): PlannedRouting {
  const plan = new PlanBuilder(snapshot)
  const claimed = claimedAddresses(context.otherSlots ?? [], 'wing')
  const sends = Array.from({ length: USB_CHANNELS.wing }, (_, i) => ({
    usb: i + 1,
    ...wingSendCarries(snapshot, i + 1),
  }))
  const open = ({ usb }: { usb: number }) =>
    !Object.values(wingAddress.send(usb)).some((a) => claimed.has(a))
  const free = (usb: number) => {
    const send = sends[usb - 1]
    return (
      send !== undefined &&
      open(send) &&
      (!send.source || (!isWingMix(send.source) && !send.channels.length))
    )
  }
  const first =
    usbSend ??
    sends
      .map(({ usb }) => usb)
      .reverse()
      .find((usb) => usb % 2 === 1 && sources.every((_, i) => free(usb + i)))
  if (first === undefined) {
    return {
      usbChannels: [],
      changes: [],
      requires: {},
      notes: [],
      needsChoice: sends.filter(open).map(({ usb, input, channels }) => ({
        usb,
        carries: input,
        rank: 4,
        why: [],
        loses: channels.map((n) => text('label.ch', { n })),
      })),
      warnings: [text('warning.noFreeMonitorSend')],
    }
  }
  sources.forEach(({ group = '', source, label }, i) => {
    const at = wingAddress.send(first + i)
    const purpose = text('purpose.monitorCarries', {
      usb: usbText([first + i]),
      what: label,
    })
    plan.want(at.group, group, purpose)
    plan.want(at.input, source, purpose)
  })
  return {
    usbChannels: sources.map((_, i) => first + i),
    changes: plan.changes,
    requires: plan.requires,
    notes: plan.notes,
    warnings: plan.warnings,
  }
}
