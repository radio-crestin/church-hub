import { syncEngineSlot } from './syncEngineSlot'
import { upsertSlot } from '../store/upsertSlot'
import type { ChainEffect, HostFxSlot } from '../types'

/** Stores a slot's new chain, then gives it to the engine. */
export async function saveChain(
  slot: HostFxSlot,
  chain: ChainEffect[],
): Promise<HostFxSlot> {
  const saved = upsertSlot({ ...slot, chain, updatedAt: Date.now() })
  await syncEngineSlot(saved)
  return saved
}
