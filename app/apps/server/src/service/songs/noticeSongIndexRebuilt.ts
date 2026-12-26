import { clearSearchCache } from './search'
import { SONGS_FTS_TABLE } from './song-search/fetchSongCandidates'
import { renewVocabulary } from '../text-search/vocabularyStore'

/** A heavy job's process wrote the song index again: searches learn its words. */
export async function noticeSongIndexRebuilt(): Promise<void> {
  clearSearchCache()
  await renewVocabulary(SONGS_FTS_TABLE)
  // Of searches made meanwhile, with the vocabulary before.
  clearSearchCache()
}
