import { deleteNextSongs } from './deleteNextSongs'
import type { SongsToDelete } from './types'
import type { HeavyJob } from '../../heavy-work/types'

/** Songs gone in one write: about a tenth of a second, so saves hardly wait. */
const SONGS_PER_WRITE = 200

/** Deletes songs some at a time, telling which; answers how many. */
export const deleteSongsJob: HeavyJob<SongsToDelete, number> = async (
  which,
  work,
) => {
  let deleted = 0
  for (let part = 0; ; part++) {
    const ids = await work.once(`songs-${part}`, () =>
      deleteNextSongs(which, SONGS_PER_WRITE),
    )
    work.tell(ids)
    deleted += ids.length
    if (ids.length < SONGS_PER_WRITE) return deleted
  }
}
