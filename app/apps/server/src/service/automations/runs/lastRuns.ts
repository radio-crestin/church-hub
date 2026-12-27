import { getRawDatabase } from '../../../db'

/** When each automation last did something (Unix ms), by its key. */
export function lastRuns(): Map<string, number> {
  const rows = getRawDatabase()
    .query<{ key: string; at: number }, []>(
      `SELECT j.value AS key, MAX(r.at) AS at
        FROM automation_runs r, json_each(r.automations) j GROUP BY j.value`,
    )
    .all()
  return new Map(rows.map(({ key, at }) => [key, at]))
}
