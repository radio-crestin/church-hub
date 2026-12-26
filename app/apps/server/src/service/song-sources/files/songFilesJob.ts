import type { SongFilesResults, SongFilesTask } from './types'
import type { HeavyJob } from '../../heavy-work/types'
import { buildBundleFiles } from '../bundle/buildBundleFiles'
import { zipBundleFiles } from '../bundle/zipBundleFiles'
import { planPublication } from '../publications/planPublication'
import { planShare } from '../shares/planShare'

/** A whole library takes a slow computer a minute or two. */
const LONGEST_MS = 5 * 60_000

/** Builds the files of the songs a church publishes, shares or exports. */
export const songFilesJob: HeavyJob<
  SongFilesTask,
  SongFilesResults[SongFilesTask['type']]
> = (task, work) => {
  work.expect(LONGEST_MS)
  switch (task.type) {
    case 'publication':
      return planPublication(task.id)
    case 'share':
      return planShare(task.id, task.force)
    case 'export': {
      const { categoryId, categoryName } = task
      return zipBundleFiles(
        buildBundleFiles(categoryId, { name: categoryName, categoryName }),
      )
    }
  }
}
