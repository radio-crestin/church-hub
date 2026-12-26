import type { SearchIndexTask } from './types'
import { getRawDatabase } from '../../db'

export type SearchIndex = 'songs' | 'schedules' | 'bible'

/** Among the heavy jobs' steps (heavy_job_steps), what is kept from one start to the next. */
const KEPT_AS = 'stale-index'

/**
 * Notes, in the same write that replaces their rows, the search indexes to
 * write again: closed before it is done, the app does it when it starts,
 * where the number of rows alone may look right.
 */
export function noteStaleIndexes(which: Pick<SearchIndexTask, SearchIndex>) {
  const note = getRawDatabase().query(
    `INSERT OR REPLACE INTO heavy_job_steps (job_id, step, result)
     VALUES ('${KEPT_AS}', ?, 'null')`,
  )
  for (const index of ['songs', 'schedules', 'bible'] as const) {
    if (which[index]) note.run(index)
  }
}

export function noteIndexWritten(index: SearchIndex): void {
  getRawDatabase()
    .query(
      `DELETE FROM heavy_job_steps WHERE job_id = '${KEPT_AS}' AND step = ?`,
    )
    .run(index)
}

export const isIndexStale = (index: SearchIndex): boolean =>
  getRawDatabase()
    .query(
      `SELECT 1 FROM heavy_job_steps WHERE job_id = '${KEPT_AS}' AND step = ?`,
    )
    .get(index) !== null
