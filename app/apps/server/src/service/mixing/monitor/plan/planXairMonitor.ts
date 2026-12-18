import { claimedXairSends } from '../../hostfx/plan/claimedXairSends'
import { PlanBuilder } from '../../hostfx/plan/PlanBuilder'
import { xairSendSource } from '../../hostfx/plan/xairSendSource'
import type { PlanContext } from '../../hostfx/types'
import { pickUsbSend } from '../../routing/pickUsbSend'
import type { RoutingSnapshot } from '../../routing/types'
import { usbSendCandidatesText } from '../../routing/usbSendCandidatesText'
import { xairAddress } from '../../routing/xairAddresses'
import type { MixSource, MonitorPlan } from '../types'

export type PlannedRouting = Pick<
  MonitorPlan,
  'usbChannels' | 'changes' | 'requires' | 'notes' | 'warnings' | 'needsChoice'
>

/**
 * The mix's X Air USB sends from the picker, one per source: one that
 * carries it already, else a free one, never a named or linked channel's
 * unless `usbSend` names it (Main R then takes the next). Post-fader, as the
 * listener hears the mix. No free send: needsChoice, nothing changes.
 */
export function planXairMonitor(
  snapshot: RoutingSnapshot,
  sources: MixSource[],
  usbSend: number | undefined,
  context: PlanContext,
): PlannedRouting {
  const plan = new PlanBuilder(snapshot)
  const claimed = claimedXairSends(context)
  const usbChannels: number[] = []
  for (const [i, { source, label }] of sources.entries()) {
    const pick = pickUsbSend(snapshot, {
      wants: (carries) => carries.kind === 'mix' && carries.src === source,
      usbSend: usbSend === undefined ? undefined : usbSend + i,
      links: context.links,
      levels: context.levels,
      claimed,
      use: 'the monitor',
    })
    if (pick.usb === undefined) {
      const candidates = pick.needsChoice ?? []
      return {
        usbChannels: [],
        changes: [],
        requires: {},
        notes: [],
        needsChoice: candidates,
        warnings: [
          `No free USB send for the monitor: every one carries a named or linked channel, a mix or another holder's audio. Ask which to take (${usbSendCandidatesText(candidates)}), then plan again with usbSend.`,
        ],
      }
    }
    const usb = pick.usb
    claimed.set(usb, `the monitor's ${label}`)
    usbChannels.push(usb)
    plan.notes.push(...pick.notes)
    plan.warnings.push(...pick.warnings)
    xairSendSource(
      plan,
      usb,
      source,
      'POST',
      `USB ${usb} carries ${label} to this computer (monitor)`,
    )
    const tap = xairAddress.sendTap(usb)
    if (tap in snapshot.values) {
      plan.want(
        tap,
        'POST',
        `USB ${usb} takes ${label} post-fader (as the listener hears it)`,
      )
    }
  }
  return {
    usbChannels,
    changes: plan.changes,
    requires: plan.requires,
    notes: plan.notes,
    warnings: plan.warnings,
  }
}
