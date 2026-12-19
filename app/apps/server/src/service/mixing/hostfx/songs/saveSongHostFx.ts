import { chainSummary } from './chainSummary'
import { songOf } from './songOf'
import { upsertSongHostFx } from './upsertSongHostFx'
import { MixingInputError } from '../../console/mixingErrors'
import { activeConsoleId } from '../slots/activeConsoleId'
import { readSlots } from '../store/readSlots'

/**
 * Saves the chosen console's Host FX chains as they are now with a song:
 * every send slot's, or the slots named. What the song had before is replaced.
 */
export function saveSongHostFx(songId?: number, slotIds?: string[]) {
  const song = songOf(songId)
  const slots = readSlots(activeConsoleId())
  const missing = (slotIds ?? []).filter(
    (id) => !slots.some((s) => s.slotId === id),
  )
  if (missing.length) {
    throw new MixingInputError(
      `No Host FX slot ${missing.join(', ')}. There are: ${slots.map((s) => s.slotId).join(', ') || 'none'}`,
    )
  }
  const chosen = slots.filter((s) =>
    slotIds ? slotIds.includes(s.slotId) : s.kind === 'send',
  )
  if (chosen.length === 0) {
    throw new MixingInputError(
      'No Host FX send to save: route one (host_fx_routing_apply) and add its effects (host_fx_add) first, or name the slots.',
    )
  }
  const saved = upsertSongHostFx({
    songId: song.key,
    slots: chosen.map((s) => ({
      slotId: s.slotId,
      name: s.name,
      chain: s.chain,
    })),
    savedAt: Date.now(),
  })
  return {
    song: song.title,
    songId: saved.songId,
    savedAt: new Date(saved.savedAt).toISOString(),
    slots: saved.slots.map((s) => s.slotId),
    summary: saved.slots.map(chainSummary),
  }
}
