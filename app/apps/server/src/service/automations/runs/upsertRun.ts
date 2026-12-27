import { getRawDatabase } from '../../../db'
import type { AutomationRun } from '../types'

/** The history keeps this many runs, the oldest dropped first. */
const MAX_RUNS = 2000

/** Adds a run to the history. */
export function upsertRun(run: Omit<AutomationRun, 'id'>): void {
  const db = getRawDatabase()
  db.query(
    `INSERT INTO automation_runs (type, automations, cause, result, change_group, at)
      VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    run.type,
    JSON.stringify(run.automations),
    JSON.stringify(run.cause),
    JSON.stringify(run.result),
    run.changeGroup,
    run.at,
  )
  db.query(
    'DELETE FROM automation_runs WHERE id <= (SELECT MAX(id) FROM automation_runs) - ?',
  ).run(MAX_RUNS)
}
