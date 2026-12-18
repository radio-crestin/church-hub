import { chainSummary } from './chainSummary'
import { takeRecallUndo } from './recallUndos'
import { MixingInputError } from '../../console/mixingErrors'
import { saveChain } from '../chain/saveChain'
import { inSlotTurn } from '../locks/inSlotTurn'
import { activeConsoleId } from '../slots/activeConsoleId'
import { readSlots } from '../store/readSlots'

/**
 * Sets the chains a song recall replaced back as they were before it (once),
 * each in the slot's turn; slots gone since are listed as missing.
 */
export async function undoSongRecall(undoId: string) {
  const consoleId = activeConsoleId()
  const undo = takeRecallUndo(undoId, consoleId)
  if (!undo) {
    throw new MixingInputError(
      `No song recall "${undoId}" to undo on this console: it was undone already, or the server restarted since.`,
    )
  }
  const restored: string[] = []
  const missing: string[] = []
  for (const kept of undo.before) {
    await inSlotTurn(consoleId, kept.slotId, async () => {
      const slot = readSlots(consoleId).find((s) => s.slotId === kept.slotId)
      if (!slot) {
        missing.push(kept.slotId)
        return
      }
      await saveChain(slot, kept.chain)
      restored.push(kept.slotId)
    })
  }
  return {
    song: undo.song,
    undone: true,
    restored,
    missing,
    summary: undo.before.map(chainSummary),
  }
}
