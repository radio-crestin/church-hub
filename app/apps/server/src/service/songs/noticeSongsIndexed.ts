import { setImmediate as nextTurn } from 'node:timers/promises'

import { clearSearchCache, indexedSongWords } from './search'
import { SONGS_FTS_TABLE } from './song-search/fetchSongCandidates'
import {
  refreshLibrarySong,
  resetLibraryVersionIndex,
  warmUpLibraryVersionIndex,
} from './song-versions/libraryVersionIndex'
import {
  loadVocabularyInSlices,
  resetVocabulary,
  updateVocabulary,
} from '../text-search/vocabularyStore'

/** Songs taken in at a time, so the server's requests never wait long. */
const SONGS_PER_TURN = 20

/**
 * A heavy job's process saved and indexed these songs (or all of them): what
 * this process keeps in memory for its searches learns about them.
 */
export async function noticeSongsIndexed(
  songIds: readonly number[] | 'all',
): Promise<void> {
  clearSearchCache()
  if (songIds === 'all') {
    resetVocabulary(SONGS_FTS_TABLE)
    resetLibraryVersionIndex()
    await loadVocabularyInSlices(SONGS_FTS_TABLE)
    return warmUpLibraryVersionIndex()
  }
  for (let at = 0; at < songIds.length; at += SONGS_PER_TURN) {
    if (at > 0) await nextTurn()
    const some = songIds.slice(at, at + SONGS_PER_TURN)
    updateVocabulary(SONGS_FTS_TABLE, [], indexedSongWords(some))
    for (const songId of some) refreshLibrarySong(songId)
  }
}
