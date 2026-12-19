import { randomUUID } from 'node:crypto'

import { planMonitor } from './planMonitor'
import { applyTracked } from '../../changes/applyTracked'
import { inConsoleTurn } from '../../changes/consoleTurn'
import type { MixChange } from '../../changes/types'
import { MixingInputError } from '../../console/mixingErrors'
import { requireSetupPermission } from '../../console/requireSetupPermission'
import { inRoutingTurn } from '../../hostfx/locks/inRoutingTurn'
import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { changeAddress } from '../../hostfx/slots/changeAddress'
import { routingMixValue } from '../../hostfx/slots/routingMixValue'
import type { RestoreValue } from '../../hostfx/types'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import type { PlanText } from '../../planText/planText'
import { usbSendCandidatesText } from '../../routing/usbSendCandidatesText'
import { readMonitorRoutings } from '../store/readMonitorRoutings'
import { upsertMonitorRouting } from '../store/upsertMonitorRouting'
import type { MixRef } from '../types'

export interface AppliedMonitor {
  mixKey: string
  label: string
  usbChannels: number[]
  /** The change-log group: undoing it puts the console back. */
  groupId: string
  applied: MixChange[]
  /** Changes the safety guard held back (an agent's): the routing is incomplete until a person applies it. */
  skipped: MixChange[]
  failed: { address: string; error: string } | null
  /** True when the console took every value. */
  complete: boolean
  notes: PlanText[]
  warnings: PlanText[]
}

/**
 * Puts the mix on USB as one tracked group (one undo) and keeps what it
 * overwrote, so release puts it back. Again on a held mix: sets back only
 * what the console lost, keeping the values it first overwrote. Refuses
 * when it would break a Host FX slot or another monitor, or when no USB
 * send is free (the person picks one), and without `mixing.setup` (the
 * routing is the console's setup). Planned and applied in the console's
 * routing turn, so what Host FX slots and other monitors claim is checked as
 * it is then, and inside it in the console's turn, so no restore or undo
 * writes between its read and its writes.
 */
export function applyMonitor(
  mix: MixRef,
  usbSend: number | undefined,
  caller: ToolCaller,
): Promise<AppliedMonitor> {
  return inRoutingTurn(activeConsoleId(), () =>
    inConsoleTurn(() => applyInTurn(mix, usbSend, caller)),
  )
}

async function applyInTurn(
  mix: MixRef,
  usbSend: number | undefined,
  caller: ToolCaller,
): Promise<AppliedMonitor> {
  const plan = await planMonitor(mix, usbSend)
  if (plan.conflicts.length) {
    throw new MixingInputError(
      'Not applied: it would break other routing (plan it to see the conflicts).',
      'monitorConflicts',
    )
  }
  if (plan.needsChoice) {
    throw new MixingInputError(
      `Not applied: no USB send is free. Ask which one the monitor may take (${usbSendCandidatesText(plan.needsChoice)}), then call again with usbSend.`,
      'monitorNeedsChoice',
    )
  }
  const changes = plan.changes.map((c) => routingMixValue(c.address, c.value))
  requireSetupPermission(changes, caller.permissions)
  const result = await applyTracked({
    changes,
    ...writerOf(caller, `Monitor: ${plan.label} on USB`),
    groupId: randomUUID(),
  })
  const saved = readMonitorRoutings(plan.consoleId).find(
    (r) => r.mixKey === plan.mixKey,
  )
  const restore: RestoreValue[] = [...(saved?.restore ?? [])]
  for (const { change, before } of result.applied) {
    const address = changeAddress(change)
    if (before === null || restore.some((r) => r.address === address)) continue
    restore.push({ address, value: before })
  }
  const now = Date.now()
  // Nothing reached the console (the guard held it back): no routing to hold or release.
  const nothingApplied = plan.changes.length > 0 && result.applied.length === 0
  if (saved || !nothingApplied)
    upsertMonitorRouting({
      consoleId: plan.consoleId,
      mixKey: plan.mixKey,
      mix: plan.mix,
      mixerKind: plan.mixerKind,
      label: plan.label,
      usbChannels: plan.usbChannels,
      requires: plan.requires,
      restore,
      groupId: result.applied.length
        ? result.groupId
        : (saved?.groupId ?? null),
      createdAt: saved?.createdAt ?? now,
      updatedAt: now,
    })
  const failed = result.failed && {
    address: changeAddress(result.failed.change),
    error: result.failed.error,
  }
  return {
    mixKey: plan.mixKey,
    label: plan.label,
    usbChannels: plan.usbChannels,
    groupId: result.groupId,
    applied: result.applied,
    skipped: result.skipped,
    failed,
    complete: !failed && result.skipped.length === 0,
    notes: plan.notes,
    warnings: plan.warnings,
  }
}
