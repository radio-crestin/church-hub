import { randomUUID } from 'node:crypto'

import { planHostFxPing } from './planHostFxPing'
import { routingMixValue } from './routingMixValue'
import { savedSlot } from './savedSlot'
import { undoPing } from './undoPing'
import { applyTracked } from '../../changes/applyTracked'
import type { UndoResult } from '../../changes/undo/types'
import { MixingInputError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { text } from '../../planText/planText'
import { engineSlotOf } from '../chain/engineSlotOf'
import { activeEngineSlots } from '../engine/activeEngineSlots'
import { callEngine } from '../engine/callEngine'
import type { EnginePing } from '../engine/types'
import { upsertEngineSlot } from '../engine/upsertEngineSlot'
import { inRoutingTurn } from '../locks/inRoutingTurn'
import { inSlotTurn } from '../locks/inSlotTurn'
import { upsertSlot } from '../store/upsertSlot'
import type { PingPlan } from '../types'

export interface SlotPing extends PingPlan {
  slotId: string
  /** The engine's measurement: round trip and the slot's total delay. */
  latency: EnginePing
  /** The loop taken off the console again (the ping group undone). */
  restored: UndoResult | null
}

/**
 * Times a slot's round trip: mutes its return and loops its USB return back
 * into its USB send (one tracked group, kept on the slot meanwhile), has the
 * audio engine ping through the loop, then always puts the console back,
 * even when the ping fails. The engine runs the slot only for the ping
 * unless it ran it already (a stopped engine is configured first). In the
 * console's routing turn and the slot's: nothing else routes or edits it
 * meanwhile.
 */
export function pingHostFxSlot(
  consoleId: string,
  slotId: string,
  caller: ToolCaller,
): Promise<SlotPing> {
  return inRoutingTurn(consoleId, () =>
    inSlotTurn(consoleId, slotId, () => pingInTurn(consoleId, slotId, caller)),
  )
}

async function pingInTurn(
  consoleId: string,
  slotId: string,
  caller: ToolCaller,
): Promise<SlotPing> {
  const slot = savedSlot(consoleId, slotId)
  if (slot.pingGroupId) {
    throw new MixingInputError(
      `A latency ping's loop is still on the console for "${slot.name}": put it back first (host_fx_ping_routing restore).`,
      text('refused.pingLoopLeft', { name: slot.name }),
    )
  }
  const plan = await planHostFxPing(slot)
  const groupId = randomUUID()
  upsertSlot({
    ...savedSlot(consoleId, slotId),
    pingGroupId: groupId,
    updatedAt: Date.now(),
  })
  const ranBefore = activeEngineSlots.has(slotId)
  let latency: EnginePing
  let restored: UndoResult | null
  try {
    const loop = await applyTracked({
      changes: plan.changes.map((c) => routingMixValue(c.address, c.value)),
      ...writerOf(caller, `Host FX: ${slot.name} latency ping`),
      groupId,
    })
    if (loop.failed || loop.skipped.length) {
      throw new MixingInputError(
        `The ping's loop wasn't set: ${loop.failed?.error ?? loop.skipped.map((c) => `${c.change.param} ${c.skipReason}`).join(', ')}.`,
        text('refused.pingLoopNotSet'),
      )
    }
    if (!ranBefore) await upsertEngineSlot(engineSlotOf(slot))
    latency = (await callEngine('fx.ping', {
      slot: slotId,
      input: plan.ping.engineReads,
      output: plan.ping.engineWrites,
    })) as EnginePing
  } finally {
    if (!ranBefore && activeEngineSlots.has(slotId)) {
      await callEngine('fx.removeSlot', { id: slotId }).catch((error) =>
        mixingLogger.error('Host FX: the engine kept the pinged slot', {
          slotId,
          error: String(error),
        }),
      )
    }
    restored = await undoPing(savedSlot(consoleId, slotId), caller)
  }
  return { slotId, ...plan, latency, restored }
}
