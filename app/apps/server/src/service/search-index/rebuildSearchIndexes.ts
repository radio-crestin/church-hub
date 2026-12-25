import type { SearchIndexTask } from './types'
import {
  resetVerseSearchState,
  VERSES_FTS_TABLE,
} from '../bible/text-search/verseSearchState'
import { runHeavyJob } from '../heavy-work/runHeavyJob'
import { noticeSongIndexRebuilt } from '../songs/noticeSongIndexRebuilt'
import { noticeSongsIndexed } from '../songs/noticeSongsIndexed'
import { loadVocabularyInSlices } from '../text-search/vocabularyStore'

/** Writes search indexes again, apart from the server (searchIndexJob). */
export async function rebuildSearchIndexes(
  which: SearchIndexTask,
): Promise<void> {
  await runHeavyJob('search-index', which)
  if (which.songs) {
    void (which.songsChanged
      ? noticeSongsIndexed('all')
      : noticeSongIndexRebuilt())
  }
  if (which.bible || which.translationId !== undefined) {
    resetVerseSearchState()
    void loadVocabularyInSlices(VERSES_FTS_TABLE)
  }
}
