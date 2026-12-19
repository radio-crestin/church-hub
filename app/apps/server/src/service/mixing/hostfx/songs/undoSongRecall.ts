import { randomUUID } from 'node:crypto'

import { chainSummary } from './chainSummary'
import { takeRecallUndo } from './recallUndos'
import { MixingInputError } from '../../console/mixingErrors'
import { VIRTUAL_MIXER } from '../../mixers/consoleTag'
import { saveChain } from '../chain/saveChain'
import type { HostFxWriter } from '../changes/types'
import { inSlotTurn } from '../locks/inSlotTurn'
import { activeConsoleId } from '../slots/activeConsoleId'
import { readSlots } from '../store/readSlots'

/**
 * Sets the chains a song recall replaced back as they were before it (once),
 * each in the slot's turn; slots gone since are listed as missing. Logged as
 * one change group of `writer`'s.
 */
export async function undoSongRecall(undoId: string, writer: HostFxWriter) {
  const consoleId = activeConsoleId()
  const undo = takeRecallUndo(undoId, consoleId)
  if (!undo) {
    throw new MixingInputError(
      `No song recall "${undoId}" to undo on this console: it was undone already, or the server restarted since.`,
    )
  }
  const log = {
    writer: { ...writer, reason: undo.song },
    groupId: randomUUID(),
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
      await saveChain(slot, kept.chain, log)
      restored.push(kept.slotId)
    })
  }
  return {
    mixer: VIRTUAL_MIXER,
    song: undo.song,
    undone: true,
    restored,
    missing,
    summary: undo.before.map(chainSummary),
  }
}
