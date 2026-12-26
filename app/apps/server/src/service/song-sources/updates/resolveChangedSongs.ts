import { UPDATES_PER_WRITE } from './applySourcePending'
import { readChangedSongs, saveChangedSongs } from './changedSongsStore'
import { saveKeptSongs } from './keptSongsStore'
import { recountSourceSongs } from './recountSourceSongs'
import type { SongUpdatesHooks } from './types'
import { updateLibrarySongs } from './updateLibrarySongs'
import { findSongSource } from '../listSongSources'

/**
 * The user's choice for some of the library songs a source changed:
 * `update` gives them the source's lyrics (a song changed here too: the
 * user chose this version over theirs),
 * `keep` keeps the library's and does not offer this version again. Either
 * way they stop waiting, some at a time.
 */
export async function resolveChangedSongs(
  sourceId: string,
  songIds: number[],
  action: 'update' | 'keep',
  { write, record, dealtWith }: SongUpdatesHooks,
): Promise<void> {
  const source = findSongSource(sourceId)
  const ids = new Set(songIds)
  for (;;) {
    const changed = readChangedSongs(sourceId)
    const picked = changed
      .filter((song) => ids.has(song.songId))
      .slice(0, UPDATES_PER_WRITE)
    if (picked.length === 0) break
    if (action === 'update') {
      await write(() => {
        const updated = updateLibrarySongs(sourceId, picked, { chosen: true })
        record(source, { added: [], updated })
      })
    } else {
      saveKeptSongs(sourceId, picked)
    }
    const done = new Set(picked)
    saveChangedSongs(
      sourceId,
      changed.filter((song) => !done.has(song)),
    )
    dealtWith(picked.length)
  }
  await write(() => recountSourceSongs(sourceId))
}
