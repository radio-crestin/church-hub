import { syncEngineSlot } from './syncEngineSlot'
import { getActiveConsole } from '../../tools/getActiveConsole'
import { readSlots } from '../store/readSlots'

/** At start-up: the chosen console's slots that have effects run again (the engine keeps nothing across restarts). */
export async function startSavedEngineSlots(): Promise<void> {
  const consoleId = getActiveConsole().console?.id
  if (!consoleId) return
  for (const slot of readSlots(consoleId)) {
    if (slot.chain.length > 0) await syncEngineSlot(slot)
  }
}
