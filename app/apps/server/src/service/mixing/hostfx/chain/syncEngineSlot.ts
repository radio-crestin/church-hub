import { engineSlotOf } from './engineSlotOf'
import { activeEngineSlots } from '../engine/activeEngineSlots'
import { callEngine } from '../engine/callEngine'
import { engineSettings } from '../engine/engineSettings'
import { syncHostFxMeters } from '../meters/syncHostFxMeters'
import type { HostFxSlot } from '../types'

/**
 * Gives the engine the slot as saved: a slot with effects runs (the engine
 * starts with its first one, told where the voice isolator's files are), one
 * with none stops. The engine changes what changed in place, smoothed.
 */
export async function syncEngineSlot(slot: HostFxSlot): Promise<void> {
  const running = activeEngineSlots.has(slot.slotId)
  if (slot.chain.length === 0) {
    if (running) await callEngine('fx.removeSlot', { id: slot.slotId })
  } else {
    if (activeEngineSlots.size === 0)
      await callEngine('fx.configure', await engineSettings())
    await callEngine('fx.upsertSlot', { slot: engineSlotOf(slot) })
  }
  await syncHostFxMeters()
}
