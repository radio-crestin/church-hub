import type { Database } from 'bun:sqlite'

/**
 * The pieces a heavy job has written (service/heavy-work): one stopped half
 * way goes on after them. A job doesn't outlive the server that runs it, so
 * what an earlier run left is dropped, but for the search indexes still to
 * write (service/search-index/staleIndexes).
 */
export function addHeavyJobSteps(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS heavy_job_steps (
      job_id TEXT NOT NULL,
      step TEXT NOT NULL,
      result TEXT NOT NULL,
      PRIMARY KEY (job_id, step)
    ) WITHOUT ROWID
  `)
  db.run("DELETE FROM heavy_job_steps WHERE job_id <> 'stale-index'")
}
