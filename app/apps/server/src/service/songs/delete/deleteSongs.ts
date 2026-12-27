import { countSongsToDelete, deleteNextSongs } from './deleteNextSongs'
import type { SongsToDelete } from './types'
import { getRawDatabase } from '../../../db'
import { automationsChanged } from '../../automations/automationsChanged'
import { runHeavyJob } from '../../heavy-work/runHeavyJob'
import { emitMixingEvent } from '../../mixing/mixingEvents'
import { announceWrittenSongs } from '../../presented-song/announceWrittenSongs'

/** Up to this many are gone in a moment, without a helper to start. */
const FEW_SONGS = 25

/**
 * Deletes songs and answers how many: thousands of them in a helper, a part
 * at a time, so that stopped in the middle the others are still whole, and
 * can be deleted again.
 */
export async function deleteSongs(which: SongsToDelete): Promise<number> {
  const songCount = countSongsToDelete(which)
  if (songCount === 0) return 0
  let deleted = songCount
  if (songCount <= FEW_SONGS) {
    announceWrittenSongs(
      getRawDatabase().transaction(() => deleteNextSongs(which, FEW_SONGS))(),
    )
  } else {
    deleted = await runHeavyJob<number>('songs-delete', which, {
      onTell: (ids) => announceWrittenSongs(ids as number[]),
    })
  }
  // Open Mixing pages re-read: bands' songs linked to them are sound-only
  // now, and a mix of its own for one stays, without its song.
  emitMixingEvent({ type: 'performers' })
  emitMixingEvent({ type: 'notes' })
  automationsChanged()
  return deleted
}
