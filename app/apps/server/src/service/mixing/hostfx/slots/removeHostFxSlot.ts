import { randomUUID } from 'node:crypto'

import { activeConsoleId } from './activeConsoleId'
import { changeAddress } from './changeAddress'
import type { RestoreHeir } from './restoreHeir'
import { routingMixValue } from './routingMixValue'
import { savedSlot } from './savedSlot'
import { undoPing } from './undoPing'
import { applyTracked } from '../../changes/applyTracked'
import type { MixChange } from '../../changes/types'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { type PlanText, text } from '../../planText/planText'
import { syncEngineSlot } from '../chain/syncEngineSlot'
import { fxReturnTarget } from '../plan/fxReturnTarget'
import { holderText } from '../plan/holderText'
import { deleteSlot } from '../store/deleteSlot'
import { readSlots } from '../store/readSlots'
import { upsertSlot } from '../store/upsertSlot'
import type { RestoreValue } from '../types'

export interface RemovedSlot {
  slotId: string
  /** The change-log group that put the values back: undoing it applies the routing again. */
  groupId: string
  restored: MixChange[]
  skipped: MixChange[]
  failed: { address: string; error: string } | null
  /** Values another holder (a slot, a monitor) still needs: they stay, and it puts them back when it goes. */
  handedOver: { address: string; to: PlanText }[]
  /** What is heard again ("FX return 2 plays the console's FX 2 again."). */
  notes: PlanText[]
  /** True when every value is back and the slot is forgotten. */
  complete: boolean
}

/**
 * Puts back every value the slot overwrote, as one tracked group (removing
 * can be undone too), after a latency ping it left; the engine stops its
 * effects once the slot is forgotten. Keeps the slot, with
 * what is still to restore, when the console or the guard refuses some.
 * `heirs`: other holders (monitors) that may still need some values; the
 * console's other slots always are.
 */
export async function removeHostFxSlot(
  slotId: string,
  caller: ToolCaller,
  heirs: RestoreHeir[] = [],
): Promise<RemovedSlot> {
  const consoleId = activeConsoleId()
  const pinged = savedSlot(consoleId, slotId)
  if (pinged.pingGroupId) await undoPing(pinged, caller)
  const slot = savedSlot(consoleId, slotId)

  const others: RestoreHeir[] = readSlots(consoleId)
    .filter((s) => s.slotId !== slotId)
    .map((other) => ({
      holder: holderText(other),
      requires: other.requires,
      restore: other.restore,
      save: (restore) =>
        upsertSlot({ ...other, restore, updatedAt: Date.now() }),
    }))
  const handedOver: RemovedSlot['handedOver'] = []
  const steps: RestoreValue[] = []
  for (const step of [...slot.restore].reverse()) {
    const heir = [...others, ...heirs].find(
      (other) => step.address in other.requires,
    )
    if (!heir) {
      steps.push(step)
      continue
    }
    if (!heir.restore.some((r) => r.address === step.address)) {
      heir.restore.push(step)
      heir.save(heir.restore)
    }
    handedOver.push({ address: step.address, to: heir.holder })
  }
  const result = await applyTracked({
    changes: steps.map((s) => routingMixValue(s.address, s.value)),
    ...writerOf(caller, `Host FX: ${slot.name} removed`),
    groupId: randomUUID(),
  })
  const done = new Set(result.applied.map((c) => changeAddress(c.change)))
  const left = slot.restore.filter(
    (r) =>
      !done.has(r.address) && !handedOver.some((h) => h.address === r.address),
  )
  if (left.length === 0) {
    deleteSlot(consoleId, slotId)
    await syncEngineSlot({ ...slot, chain: [] })
  } else upsertSlot({ ...slot, restore: left, updatedAt: Date.now() })

  const fx = fxReturnTarget(slot.request)
  const back = fx !== undefined && done.has(`/rtn/${fx}/preamp/rtnsw`)
  const failed = result.failed && {
    address: changeAddress(result.failed.change),
    error: result.failed.error,
  }
  return {
    slotId,
    groupId: result.groupId,
    restored: result.applied,
    skipped: result.skipped,
    failed,
    handedOver,
    notes: back ? [text('note.fxBack', { n: fx })] : [],
    complete: left.length === 0,
  }
}
