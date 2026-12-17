import { lt } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingPlaybookRuns } from '../../../../db/schema/mixing-playbooks'

/** Drops the runs last reported before `time` (ms); how many went. */
export function deletePlaybookRunsBefore(time: number): number {
  return getDatabase()
    .delete(mixingPlaybookRuns)
    .where(lt(mixingPlaybookRuns.updatedAt, new Date(time)))
    .returning({ key: mixingPlaybookRuns.key })
    .all().length
}
