import { engineSlotOf } from './engineSlotOf'
import { syncEngineSlot } from './syncEngineSlot'
import { activeEngineSlots } from '../engine/activeEngineSlots'
import { callEngine } from '../engine/callEngine'
import { configureEngine } from '../engine/configureEngine'
import { inSlotTurn } from '../locks/inSlotTurn'
import { readSlots } from '../store/readSlots'

/**
 * The engine runs this console's slots that have effects it may run, and no
 * other's (the engine keeps nothing across restarts, and another console's
 * slots stop), on the sound card this console's settings choose. Each slot
 * goes in its turn, as saved then.
 */
export async function runConsoleSlots(consoleId: string): Promise<void> {
  const slots = readSlots(consoleId)
  const wanted = new Set(
    slots
      .filter((slot) => engineSlotOf(slot).chain.length > 0)
      .map((slot) => slot.slotId),
  )
  for (const id of [...activeEngineSlots]) {
    if (!wanted.has(id)) await callEngine('fx.removeSlot', { id })
  }
  await configureEngine()
  for (const { slotId } of slots) {
    await inSlotTurn(consoleId, slotId, async () => {
      const slot = readSlots(consoleId).find((s) => s.slotId === slotId)
      if (slot) await syncEngineSlot(slot)
    })
  }
}
