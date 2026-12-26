import { updateScheduleSearchIndex } from './search'
import { getRawDatabase } from '../../db'
import type { HeavyWork } from '../heavy-work/types'

/** Writes every presentation's row of the search index again, one at a time. */
export async function reindexSchedules(work: HeavyWork): Promise<void> {
  const db = getRawDatabase()
  const schedules = db
    .query<{ id: number }, []>('SELECT id FROM schedules')
    .all()
  for (const { id } of schedules) {
    await work.write(() => updateScheduleSearchIndex(id))
  }
  await work.write(() =>
    db.run(
      'DELETE FROM schedules_fts WHERE schedule_id NOT IN (SELECT id FROM schedules)',
    ),
  )
}
