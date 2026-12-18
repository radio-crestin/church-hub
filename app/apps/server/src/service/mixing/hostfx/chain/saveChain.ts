import { syncEngineSlot } from './syncEngineSlot'
import { savedSlot } from '../slots/savedSlot'
import { upsertSlot } from '../store/upsertSlot'
import type { ChainEffect, HostFxSlot } from '../types'

/**
 * Stores a slot's new chain over the slot as saved now (its routing may have
 * moved meanwhile), then gives it to the engine. Run in the slot's turn.
 */
export async function saveChain(
  slot: HostFxSlot,
  chain: ChainEffect[],
): Promise<HostFxSlot> {
  const now = savedSlot(slot.consoleId, slot.slotId)
  const saved = upsertSlot({ ...now, chain, updatedAt: Date.now() })
  await syncEngineSlot(saved)
  return saved
}
