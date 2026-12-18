import { readConsoleRouting } from './readConsoleRouting'
import { planPingRouting } from '../plan/planPingRouting'
import { muteAddress } from '../plan/stripNames'
import { xairReturnStrip } from '../plan/xairReturnStrip'
import type { HostFxSlot, PingPlan } from '../types'

/** The latency ping's loop for a saved slot, on the console as it is now: nothing is written. */
export async function planHostFxPing(slot: HostFxSlot): Promise<PingPlan> {
  const snapshot = await readConsoleRouting((kind) => [
    muteAddress(
      kind,
      kind === 'xair'
        ? xairReturnStrip(slot)
        : (slot.engine.outputs[0] as number),
    ),
  ])
  return planPingRouting(snapshot, slot)
}
