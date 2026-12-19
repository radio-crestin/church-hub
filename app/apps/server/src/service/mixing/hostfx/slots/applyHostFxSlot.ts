import { randomUUID } from 'node:crypto'

import { activeConsoleId } from './activeConsoleId'
import { changeAddress } from './changeAddress'
import { planHostFxSlot } from './planHostFxSlot'
import { routingMixValue } from './routingMixValue'
import { applyTracked } from '../../changes/applyTracked'
import type { MixChange } from '../../changes/types'
import { MixingInputError } from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { type PlanText, text } from '../../planText/planText'
import { usbSendCandidatesText } from '../../routing/usbSendCandidatesText'
import { syncEngineSlot } from '../chain/syncEngineSlot'
import { inRoutingTurn } from '../locks/inRoutingTurn'
import { inSlotTurn } from '../locks/inSlotTurn'
import { readSlots } from '../store/readSlots'
import { upsertSlot } from '../store/upsertSlot'
import type { EngineMapping, HostFxRequest, RestoreValue } from '../types'

export interface AppliedSlot {
  slotId: string
  name: string
  label: string
  /** The change-log group: undoing it puts the console back. */
  groupId: string
  applied: MixChange[]
  /** Changes the safety guard held back (an agent's): the routing is incomplete until a person applies it. */
  skipped: MixChange[]
  failed: { address: string; error: string } | null
  /** True when the console took every value. */
  complete: boolean
  engine: EngineMapping
  notes: PlanText[]
  warnings: PlanText[]
}

/**
 * Applies a slot's routing as one tracked group (one undo), and keeps what
 * it overwrote so removing the slot puts it back. Refuses when it would
 * break another slot, when no USB send or pair is free (the person picks
 * one), and, unless `confirmed`, when the return lands on a channel in use.
 * Applying a saved slot again keeps the values it first overwrote. Planned
 * and applied in the console's routing turn, so what other slots and
 * monitors claim is checked as it is then.
 */
export function applyHostFxSlot(
  request: HostFxRequest,
  slotId: string | undefined,
  confirmed: boolean,
  caller: ToolCaller,
): Promise<AppliedSlot> {
  return inRoutingTurn(activeConsoleId(), () =>
    applyInTurn(request, slotId, confirmed, caller),
  )
}

async function applyInTurn(
  request: HostFxRequest,
  slotId: string | undefined,
  confirmed: boolean,
  caller: ToolCaller,
): Promise<AppliedSlot> {
  const plan = await planHostFxSlot(request, slotId)
  if (plan.conflicts.length) {
    throw new MixingInputError(
      'Not applied: it would break other routing (plan it to see the conflicts).',
      text('refused.conflicts'),
    )
  }
  if (plan.needsChoice) {
    throw new MixingInputError(
      `Not applied: no USB send is free. Ask which one the slot may take (${usbSendCandidatesText(plan.needsChoice)}), then call again with usbSend.`,
      text('refused.needsUsbSend'),
    )
  }
  if (plan.needsReturnChoice) {
    throw new MixingInputError(
      `Not applied: no USB pair is free for the FX return. Ask which one it may play (USB ${plan.needsReturnChoice.map((c) => `${c.usb}-${c.usb + 1}`).join(', ')}; the plan's needsReturnChoice says what each carries), then call again with usbReturn.`,
      text('refused.needsUsbReturn'),
    )
  }
  if (plan.occupied.length && !confirmed) {
    throw new MixingInputError(
      `Not applied: the ${request.kind === 'send' ? 'return' : 'insert'} lands on a channel in use (plan it to see which). Pick a free channel${request.kind === 'send' ? ' for returnTo' : ''}, or ask and call again with confirm: true only if they say it can go.`,
      text(
        request.kind === 'send'
          ? 'refused.returnOccupied'
          : 'refused.insertOccupied',
      ),
    )
  }

  const result = await applyTracked({
    changes: plan.changes.map((c) => routingMixValue(c.address, c.value)),
    ...writerOf(caller, `Host FX: ${plan.name} routing`),
    groupId: randomUUID(),
  })
  // Saved, and its effects follow the routing to the USB channels it uses now, in the slot's turn.
  await inSlotTurn(plan.consoleId, plan.slotId, async () => {
    const saved = readSlots(plan.consoleId).find(
      (s) => s.slotId === plan.slotId,
    )
    const restore: RestoreValue[] = [...(saved?.restore ?? [])]
    for (const { change, before } of result.applied) {
      const address = changeAddress(change)
      if (before === null || restore.some((r) => r.address === address))
        continue
      restore.push({ address, value: before })
    }
    const now = Date.now()
    const stored = upsertSlot({
      consoleId: plan.consoleId,
      slotId: plan.slotId,
      name: plan.name,
      label: plan.label,
      kind: plan.kind,
      mixerKind: plan.mixerKind,
      request: { ...request, name: plan.name },
      requires: plan.requires,
      engine: plan.engine,
      restore,
      notes: plan.notes,
      groupId: result.applied.length
        ? result.groupId
        : (saved?.groupId ?? null),
      pingGroupId: saved?.pingGroupId ?? null,
      chain: saved?.chain ?? [],
      createdAt: saved?.createdAt ?? now,
      updatedAt: now,
    })
    await syncEngineSlot(stored)
  })
  const failed = result.failed && {
    address: changeAddress(result.failed.change),
    error: result.failed.error,
  }
  return {
    slotId: plan.slotId,
    name: plan.name,
    label: plan.label,
    groupId: result.groupId,
    applied: result.applied,
    skipped: result.skipped,
    failed,
    complete: !failed && result.skipped.length === 0,
    engine: plan.engine,
    notes: plan.notes,
    warnings: plan.warnings,
  }
}
