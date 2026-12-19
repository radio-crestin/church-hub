import { syncEngineSlot } from './syncEngineSlot'
import { chainWrites } from '../changes/chainWrites'
import { logHostFxWrites } from '../changes/logHostFxWrites'
import type { ChainLog } from '../changes/types'
import { savedSlot } from '../slots/savedSlot'
import { upsertSlot } from '../store/upsertSlot'
import type { ChainEffect, HostFxSlot } from '../types'

/**
 * Stores a slot's new chain over the slot as saved now (its routing may have
 * moved meanwhile), then gives it to the engine and, given `log`, logs what
 * moved in the change log (an undo logs its own). Run in the slot's turn.
 */
export async function saveChain(
  slot: HostFxSlot,
  chain: ChainEffect[],
  log: ChainLog | null,
): Promise<HostFxSlot> {
  const now = savedSlot(slot.consoleId, slot.slotId)
  const saved = upsertSlot({ ...now, chain, updatedAt: Date.now() })
  await syncEngineSlot(saved)
  if (log) logHostFxWrites(chainWrites(saved, now.chain, chain), log)
  return saved
}
