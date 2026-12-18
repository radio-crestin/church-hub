import { describeSlot } from './describeSlot'
import { saveChain } from './saveChain'
import { slotEffect } from './slotEffect'
import { inSlotTurn } from '../locks/inSlotTurn'
import { activeConsoleId } from '../slots/activeConsoleId'
import { savedSlot } from '../slots/savedSlot'

/** Takes one effect out of a slot's chain (it fades out), in the slot's turn; the engine stops the slot with its last effect. The routing stays. */
export function removeEffect(slotId: string, effectId: string) {
  const consoleId = activeConsoleId()
  return inSlotTurn(consoleId, slotId, async () => {
    const slot = savedSlot(consoleId, slotId)
    const effect = slotEffect(slot, effectId)
    await saveChain(
      slot,
      slot.chain.filter((e) => e.id !== effect.id),
    )
    return { removed: effect.id, slot: await describeSlot(slotId) }
  })
}
