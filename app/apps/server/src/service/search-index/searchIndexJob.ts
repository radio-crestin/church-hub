import type { SearchIndexTask } from './types'
import { indexTranslation } from '../bible/text-search/indexTranslation'
import { reindexVerses } from '../bible/text-search/reindexVerses'
import type { HeavyJob } from '../heavy-work/types'
import { reindexSchedules } from '../schedules/reindexSchedules'
import { reindexSongs } from '../songs/song-search/reindexSongs'

/**
 * Writes search indexes again, a little at a time: searches go on finding
 * everything meanwhile, and saves go between two pieces.
 */
export const searchIndexJob: HeavyJob<SearchIndexTask, void> = async (
  { songs, schedules, bible, translationId },
  work,
) => {
  if (songs) await reindexSongs(work)
  if (schedules) await reindexSchedules(work)
  if (bible) await reindexVerses(work)
  if (translationId !== undefined) await indexTranslation(translationId, work)
}
