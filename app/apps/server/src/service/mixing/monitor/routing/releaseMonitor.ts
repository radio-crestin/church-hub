import { randomUUID } from 'node:crypto'

import { applyTracked } from '../../changes/applyTracked'
import { inConsoleTurn } from '../../changes/consoleTurn'
import type { MixChange } from '../../changes/types'
import { inRoutingTurn } from '../../hostfx/locks/inRoutingTurn'
import { hostFxExtraAddresses } from '../../hostfx/plan/hostFxExtraAddresses'
import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { changeAddress } from '../../hostfx/slots/changeAddress'
import { readConsoleRouting } from '../../hostfx/slots/readConsoleRouting'
import { routingMixValue } from '../../hostfx/slots/routingMixValue'
import { readSlots } from '../../hostfx/store/readSlots'
import { upsertSlot } from '../../hostfx/store/upsertSlot'
import type { RestoreValue } from '../../hostfx/types'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { type PlanText, text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { handToRecording } from '../../routing/handToRecording'
import { routingHolders } from '../../routing/routingHolders'
import { runningRecordingClaim } from '../../routing/runningRecordingClaim'
import { mixKeyOf } from '../plan/mixKeyOf'
import { deleteMonitorRouting } from '../store/deleteMonitorRouting'
import { readMonitorRoutings } from '../store/readMonitorRoutings'
import { upsertMonitorRouting } from '../store/upsertMonitorRouting'
import { endMonitorStream } from '../stream/endMonitorStream'
import type { MixRef } from '../types'

export interface ReleasedMonitor {
  mixKey: string
  /** False when nothing was routed for the mix. */
  released: boolean
  /** The change-log group that put the values back: undoing it routes the mix again. */
  groupId: string | null
  restored: MixChange[]
  skipped: MixChange[]
  failed: { address: string; error: string } | null
  /** Values a Host FX slot, another monitor or a running recording still needs: they stay, and that holder puts them back when it goes. */
  handedOver: { address: string; to: PlanText }[]
  /** True when every value is back and the routing is forgotten. */
  complete: boolean
}

/**
 * Puts back every value the monitor overwrote, last change first, as one
 * tracked group. A value another holder (a Host FX slot, a monitor, a
 * recording running) still needs is handed to it instead. Keeps the routing, with what is still to restore, when the
 * console or the guard refuses some. Its listeners are told the mix was
 * released and their stream ends: the USB sends no longer carry it. Runs in
 * the console's routing turn, then its console turn, like applyMonitor.
 */
export function releaseMonitor(
  mix: MixRef,
  caller: ToolCaller,
): Promise<ReleasedMonitor> {
  const consoleId = activeConsoleId()
  return inRoutingTurn(consoleId, () =>
    inConsoleTurn(() => releaseInTurn(consoleId, mix, caller)),
  )
}

async function releaseInTurn(
  consoleId: string,
  mix: MixRef,
  caller: ToolCaller,
): Promise<ReleasedMonitor> {
  const mixKey = mixKeyOf(mix)
  const all = readMonitorRoutings(consoleId)
  const routing = all.find((r) => r.mixKey === mixKey)
  if (!routing) {
    return {
      mixKey,
      released: false,
      groupId: null,
      restored: [],
      skipped: [],
      failed: null,
      handedOver: [],
      complete: true,
    }
  }
  const slots = readSlots(consoleId)
  const monitors = all.filter((r) => r.mixKey !== mixKey)
  // A recording running keeps what it records: its values go back when it ends, not mid-take.
  const recording =
    routingHolders.get(consoleId)?.kind === 'recording'
      ? runningRecordingClaim(
          consoleId,
          await readConsoleRouting(hostFxExtraAddresses),
        )
      : null
  const handedOver: ReleasedMonitor['handedOver'] = []
  const steps: RestoreValue[] = []
  for (const step of [...routing.restore].reverse()) {
    const slot = slots.find((s) => step.address in s.requires)
    const monitor = slot
      ? undefined
      : monitors.find((m) => step.address in m.requires)
    if (!slot && !monitor) {
      if (recording && step.address in recording.requires) {
        handToRecording(consoleId, step.address, step.value)
        handedOver.push({
          address: step.address,
          to: recording.holder ?? rawText(recording.name),
        })
      } else {
        steps.push(step)
      }
      continue
    }
    const heir = slot ?? monitor
    if (heir && !heir.restore.some((r) => r.address === step.address)) {
      heir.restore.push(step)
      if (slot) upsertSlot({ ...slot, updatedAt: Date.now() })
      else if (monitor)
        upsertMonitorRouting({ ...monitor, updatedAt: Date.now() })
    }
    handedOver.push({
      address: step.address,
      to: slot
        ? text('label.slot', { name: slot.name })
        : text('label.monitorHolder', { what: rawText(monitor?.label ?? '') }),
    })
  }
  const result = await applyTracked({
    changes: steps.map((s) => routingMixValue(s.address, s.value)),
    ...writerOf(caller, `Monitor: ${routing.label} released`),
    groupId: randomUUID(),
  })
  endMonitorStream(mixKey, {
    code: 'released',
    message: `${routing.label} was taken off USB.`,
  })
  const done = new Set(result.applied.map((c) => changeAddress(c.change)))
  const left = routing.restore.filter(
    (r) =>
      !done.has(r.address) && !handedOver.some((h) => h.address === r.address),
  )
  if (left.length === 0) deleteMonitorRouting(consoleId, mixKey)
  else
    upsertMonitorRouting({ ...routing, restore: left, updatedAt: Date.now() })
  const failed = result.failed && {
    address: changeAddress(result.failed.change),
    error: result.failed.error,
  }
  return {
    mixKey,
    released: true,
    groupId: result.applied.length ? result.groupId : null,
    restored: result.applied,
    skipped: result.skipped,
    failed,
    handedOver,
    complete: left.length === 0,
  }
}
