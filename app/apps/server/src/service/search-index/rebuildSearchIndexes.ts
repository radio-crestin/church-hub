import type { SearchIndexTask } from './types'
import { createLogger } from '../../utils/logger'
import {
  resetVerseSearchState,
  VERSES_FTS_TABLE,
} from '../bible/text-search/verseSearchState'
import { runHeavyJob } from '../heavy-work/runHeavyJob'
import { announceWrittenSongs } from '../presented-song/announceWrittenSongs'
import { noticeSongIndexRebuilt } from '../songs/noticeSongIndexRebuilt'
import { loadVocabularyInSlices } from '../text-search/vocabularyStore'

const logger = createLogger('search-index')

let last: Promise<unknown> = Promise.resolve()

/**
 * Writes search indexes again, apart from the server (searchIndexJob): one
 * after another, as two at once would write into the same new index.
 */
export function rebuildSearchIndexes(which: SearchIndexTask): Promise<void> {
  const rebuilt = last.then(() => rebuild(which))
  last = rebuilt.catch(() => {})
  return rebuilt
}

/**
 * The same for rows that are saved already: they are there whatever happens
 * to their index, which is written at the next start when it fails here.
 */
export async function indexSavedRows(which: SearchIndexTask): Promise<void> {
  try {
    await rebuildSearchIndexes(which)
  } catch (error) {
    logger.error(`Not indexed until the next start: ${error}`)
  }
}

async function rebuild(which: SearchIndexTask): Promise<void> {
  await runHeavyJob('search-index', which)
  if (which.songs) {
    if (which.songsChanged) announceWrittenSongs('all')
    else void noticeSongIndexRebuilt()
  }
  if (which.bible || which.translationId !== undefined) {
    resetVerseSearchState()
    void loadVocabularyInSlices(VERSES_FTS_TABLE)
  }
}
