import { skippedPlugins } from './skippedPlugins'
import type { EngineSlot } from '../engine/types'
import type { HostFxSlot } from '../types'

/**
 * A saved slot as the engine takes it: its USB channels and its chain, less
 * the installed plug-ins while they are off on this computer (the rest of
 * the chain runs; the slot says which it skips).
 */
export function engineSlotOf(slot: HostFxSlot): EngineSlot {
  const skipped = new Set(skippedPlugins(slot.chain))
  return {
    id: slot.slotId,
    name: slot.name,
    kind: slot.kind,
    ...slot.engine,
    chain: slot.chain.filter((e) => !skipped.has(e.id)),
  }
}
