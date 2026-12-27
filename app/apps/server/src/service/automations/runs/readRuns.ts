import { type RunRow, toRun } from './toRun'
import { getRawDatabase } from '../../../db'
import type { AutomationRun, AutomationType } from '../types'

/** The newest runs of these groups, before `before` (a run's id) when given. */
export function readRuns(
  types: AutomationType[],
  limit: number,
  before?: number,
): AutomationRun[] {
  return getRawDatabase()
    .query<RunRow, [string, number, number]>(
      `SELECT * FROM automation_runs
        WHERE type IN (SELECT value FROM json_each(?)) AND id < ?
        ORDER BY id DESC LIMIT ?`,
    )
    .all(JSON.stringify(types), before ?? Number.MAX_SAFE_INTEGER, limit)
    .map(toRun)
}
