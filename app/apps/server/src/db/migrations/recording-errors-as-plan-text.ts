import type { Database } from 'bun:sqlite'

/**
 * A recording's error is a PlanText (said in the person's language): an English one an earlier build saved becomes
 * `{key: 'raw', params: {value}}`, shown as it is. Idempotent.
 */
export function recordingErrorsAsPlanText(db: Database): void {
  db.run(`
    UPDATE mixing_recordings
    SET error = json_object('key', 'raw', 'params', json_object('value', error))
    WHERE error IS NOT NULL
      AND (json_valid(error) = 0 OR json_type(error) != 'object')
  `)
}
