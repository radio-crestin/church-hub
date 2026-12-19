import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingSongHostFx } from '../../../../db/schema/mixing'
import { emitMixingEvent } from '../../mixingEvents'

/** Forgets what was saved with a song, and tells the Mixing pages. */
export function deleteSongHostFx(songId: string): void {
  getDatabase()
    .delete(mixingSongHostFx)
    .where(eq(mixingSongHostFx.songId, songId))
    .run()
  emitMixingEvent({ type: 'hostfx' })
}
