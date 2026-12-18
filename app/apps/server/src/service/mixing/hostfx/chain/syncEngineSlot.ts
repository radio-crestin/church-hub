import { engineSlotOf } from './engineSlotOf'
import { activeEngineSlots } from '../engine/activeEngineSlots'
import { callEngine } from '../engine/callEngine'
import { upsertEngineSlot } from '../engine/upsertEngineSlot'
import { syncHostFxMeters } from '../meters/syncHostFxMeters'
import type { HostFxSlot } from '../types'

/**
 * Gives the engine the slot as saved: a slot with effects it may run runs
 * (the engine starts with its first one, told where the voice isolator's
 * files are), one with none stops. The engine changes what changed in place,
 * smoothed.
 */
export async function syncEngineSlot(slot: HostFxSlot): Promise<void> {
  const engineSlot = engineSlotOf(slot)
  if (engineSlot.chain.length === 0) {
    if (activeEngineSlots.has(slot.slotId))
      await callEngine('fx.removeSlot', { id: slot.slotId })
  } else await upsertEngineSlot(engineSlot)
  await syncHostFxMeters()
}
