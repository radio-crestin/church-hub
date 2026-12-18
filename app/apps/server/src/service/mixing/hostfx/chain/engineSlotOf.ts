import type { EngineSlot } from '../engine/types'
import type { HostFxSlot } from '../types'

/** A saved slot as the engine takes it: its USB channels and its chain. */
export function engineSlotOf(slot: HostFxSlot): EngineSlot {
  return {
    id: slot.slotId,
    name: slot.name,
    kind: slot.kind,
    ...slot.engine,
    chain: slot.chain,
  }
}
