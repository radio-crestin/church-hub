import { noticeSongIndexRebuilt } from './noticeSongIndexRebuilt'
import { clearSearchCache, indexedSongWords } from './search'
import { SONGS_FTS_TABLE } from './song-search/fetchSongCandidates'
import {
  refreshLibrarySong,
  resetLibraryVersionIndex,
  warmUpLibraryVersionIndex,
} from './song-versions/libraryVersionIndex'
import { takeTurns } from '../../utils/takeTurns'
import { updateVocabulary } from '../text-search/vocabularyStore'

/** Songs taken in between two looks at the clock: a few milliseconds. */
const SONGS_AT_ONCE = 5

/** One batch after another: several at once would share a turn, and hold the slides. */
let lastNoticed: Promise<void> = Promise.resolve()

/**
 * A heavy job's process saved and indexed these songs (or all of them): what
 * this process keeps in memory for its searches learns about them.
 */
export async function noticeSongsIndexed(
  songIds: readonly number[] | 'all',
): Promise<void> {
  if (songIds === 'all') {
    resetLibraryVersionIndex()
    await noticeSongIndexRebuilt()
    return warmUpLibraryVersionIndex()
  }
  clearSearchCache()
  const noticed = lastNoticed.then(() => takeIn(songIds))
  lastNoticed = noticed.catch(() => {})
  return noticed
}

async function takeIn(songIds: readonly number[]): Promise<void> {
  const turns = takeTurns()
  for (let at = 0; at < songIds.length; at += SONGS_AT_ONCE) {
    const some = songIds.slice(at, at + SONGS_AT_ONCE)
    updateVocabulary(SONGS_FTS_TABLE, [], indexedSongWords(some))
    for (const songId of some) refreshLibrarySong(songId)
    await turns.give()
  }
}
