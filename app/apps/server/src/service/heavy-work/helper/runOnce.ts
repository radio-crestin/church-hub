import { getRawDatabase } from '../../../db'

/**
 * Runs `piece` in one transaction with a note that it is done
 * (heavy_job_steps): a job started again reads what it answered, and never
 * runs it twice, wherever it was stopped.
 */
export function runOnce<T>(jobId: string, step: string, piece: () => T): T {
  const db = getRawDatabase()
  return db
    .transaction(() => {
      const done = db
        .query<{ result: string }, [string, string]>(
          'SELECT result FROM heavy_job_steps WHERE job_id = ? AND step = ?',
        )
        .get(jobId, step)
      if (done) return JSON.parse(done.result) as T
      const result = piece()
      db.query(
        'INSERT INTO heavy_job_steps (job_id, step, result) VALUES (?, ?, ?)',
      ).run(jobId, step, JSON.stringify(result ?? null))
      return result
    })
    .immediate()
}
