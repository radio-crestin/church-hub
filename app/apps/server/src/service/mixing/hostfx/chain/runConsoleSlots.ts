import { syncEngineSlot } from './syncEngineSlot'
import { activeEngineSlots } from '../engine/activeEngineSlots'
import { callEngine } from '../engine/callEngine'
import { configureEngine } from '../engine/configureEngine'
import { readSlots } from '../store/readSlots'

/**
 * The engine runs this console's slots that have effects, and no other's
 * (the engine keeps nothing across restarts, and another console's slots
 * stop), on the sound card this console's settings choose.
 */
export async function runConsoleSlots(consoleId: string): Promise<void> {
  const slots = readSlots(consoleId).filter((slot) => slot.chain.length > 0)
  const wanted = new Set(slots.map((slot) => slot.slotId))
  for (const id of [...activeEngineSlots]) {
    if (!wanted.has(id)) await callEngine('fx.removeSlot', { id })
  }
  await configureEngine()
  for (const slot of slots) await syncEngineSlot(slot)
}
