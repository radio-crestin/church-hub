import { describeSlot } from './describeSlot'
import { saveChain } from './saveChain'
import { slotEffect } from './slotEffect'
import { activeConsoleId } from '../slots/activeConsoleId'
import { savedSlot } from '../slots/savedSlot'

/** Takes one effect out of a slot's chain (it fades out); the engine stops the slot with its last effect. The routing stays. */
export async function removeEffect(slotId: string, effectId: string) {
  const slot = savedSlot(activeConsoleId(), slotId)
  const effect = slotEffect(slot, effectId)
  await saveChain(
    slot,
    slot.chain.filter((e) => e.id !== effect.id),
  )
  return { removed: effect.id, slot: await describeSlot(slotId) }
}
