import { randomUUID } from 'node:crypto'

import { chainSummary } from './chainSummary'
import { readSongHostFx } from './readSongHostFx'
import { keepRecallUndo } from './recallUndos'
import { songOf } from './songOf'
import type { SongHostFxSlot } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { VIRTUAL_MIXER } from '../../mixers/consoleTag'
import { saveChain } from '../chain/saveChain'
import type { HostFxWriter } from '../changes/types'
import { inSlotTurn } from '../locks/inSlotTurn'
import { activeConsoleId } from '../slots/activeConsoleId'
import { readSlots } from '../store/readSlots'

/**
 * Sets each slot's chain back as it was saved with the song (effects,
 * parameters, bypass, a plug-in's state), each in the slot's turn. The engine
 * changes them smoothed; slots the console no longer has are listed as
 * missing. What it replaced is kept as it goes, so undoId sets it back
 * (undoSongRecall) even when a later slot failed: that error then names it.
 * Logged as one change group of `writer`'s, for the song (Changes undoes it too).
 */
export async function recallSongHostFx(
  songId: number | undefined,
  writer: HostFxWriter,
) {
  const song = songOf(songId)
  const log = {
    writer: { ...writer, reason: song.title },
    groupId: randomUUID(),
  }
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
  const keep = () =>
    before.length
      ? keepRecallUndo({ consoleId, song: song.title, before })
      : null
  try {
    for (const kept of saved.slots) {
      await inSlotTurn(consoleId, kept.slotId, async () => {
        const slot = readSlots(consoleId).find((s) => s.slotId === kept.slotId)
        if (!slot) {
          missing.push(kept.slotId)
          return
        }
        before.push({ slotId: slot.slotId, name: slot.name, chain: slot.chain })
        await saveChain(slot, kept.chain, log)
        recalled.push(kept.slotId)
      })
    }
  } catch (error) {
    const undoId = keep()
    if (undoId && error instanceof Error) {
      error.message += ` (the slots recalled before it can be set back: song_recall_host_fx with undo "${undoId}")`
    }
    throw error
  }
  const undoId = keep()
  return {
    mixer: VIRTUAL_MIXER,
    song: song.title,
    recalled,
    missing,
    undoId,
    summary: saved.slots.map(chainSummary),
  }
}
