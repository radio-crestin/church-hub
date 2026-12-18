import { chainSummary } from './chainSummary'
import { readSongHostFx } from './readSongHostFx'
import { songOf } from './songOf'
import { MixingInputError } from '../../console/mixingErrors'
import { saveChain } from '../chain/saveChain'
import { activeConsoleId } from '../slots/activeConsoleId'
import { readSlots } from '../store/readSlots'

/**
 * Sets each slot's chain back as it was saved with the song (effects,
 * parameters, bypass, a plug-in's state). The engine changes them smoothed;
 * slots the console no longer has are listed as missing.
 */
export async function recallSongHostFx(songId?: number) {
  const song = songOf(songId)
  const saved = readSongHostFx(song.key)
  if (!saved) {
    throw new MixingInputError(
      `Nothing is saved for "${song.title}": song_save_host_fx when the song sounds right.`,
    )
  }
  const slots = readSlots(activeConsoleId())
  const recalled: string[] = []
  const missing: string[] = []
  for (const kept of saved.slots) {
    const slot = slots.find((s) => s.slotId === kept.slotId)
    if (!slot) {
      missing.push(kept.slotId)
      continue
    }
    await saveChain(slot, kept.chain)
    recalled.push(kept.slotId)
  }
  return {
    song: song.title,
    recalled,
    missing,
    summary: saved.slots.map(chainSummary),
  }
}
