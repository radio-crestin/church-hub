import { chainSummary } from './chainSummary'
import { readSongHostFx } from './readSongHostFx'
import { keepRecallUndo } from './recallUndos'
import { songOf } from './songOf'
import type { SongHostFxSlot } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { saveChain } from '../chain/saveChain'
import { inSlotTurn } from '../locks/inSlotTurn'
import { activeConsoleId } from '../slots/activeConsoleId'
import { readSlots } from '../store/readSlots'

/**
 * Sets each slot's chain back as it was saved with the song (effects,
 * parameters, bypass, a plug-in's state), each in the slot's turn. The engine
 * changes them smoothed; slots the console no longer has are listed as
 * missing. What it replaced is kept: undoId sets it back (undoSongRecall).
 */
export async function recallSongHostFx(songId?: number) {
  const song = songOf(songId)
  const saved = readSongHostFx(song.key)
  if (!saved) {
    throw new MixingInputError(
      `Nothing is saved for "${song.title}": song_save_host_fx when the song sounds right.`,
    )
  }
  const consoleId = activeConsoleId()
  const recalled: string[] = []
  const missing: string[] = []
  const before: SongHostFxSlot[] = []
  for (const kept of saved.slots) {
    await inSlotTurn(consoleId, kept.slotId, async () => {
      const slot = readSlots(consoleId).find((s) => s.slotId === kept.slotId)
      if (!slot) {
        missing.push(kept.slotId)
        return
      }
      before.push({ slotId: slot.slotId, name: slot.name, chain: slot.chain })
      await saveChain(slot, kept.chain)
      recalled.push(kept.slotId)
    })
  }
  const undoId = before.length
    ? keepRecallUndo({ consoleId, song: song.title, before })
    : null
  return {
    song: song.title,
    recalled,
    missing,
    undoId,
    summary: saved.slots.map(chainSummary),
  }
}
