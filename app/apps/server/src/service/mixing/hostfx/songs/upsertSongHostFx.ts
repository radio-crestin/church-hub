import type { SongHostFx } from './types'
import { getDatabase } from '../../../../db'
import { mixingSongHostFx } from '../../../../db/schema/mixing'
import { emitMixingEvent } from '../../mixingEvents'

/** Saves a song's Host FX (replacing what it had), and tells the Mixing pages. */
export function upsertSongHostFx(saved: SongHostFx): SongHostFx {
  const row = {
    slots: JSON.stringify(saved.slots),
    savedAt: new Date(saved.savedAt),
  }
  getDatabase()
    .insert(mixingSongHostFx)
    .values({ ...row, songId: saved.songId })
    .onConflictDoUpdate({ target: mixingSongHostFx.songId, set: row })
    .run()
  emitMixingEvent({ type: 'hostfx' })
  return saved
}
