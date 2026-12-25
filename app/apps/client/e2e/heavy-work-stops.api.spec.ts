import { execFile } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { expect, test } from '@playwright/test'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'

/**
 * T-400: when heavy jobs are stopped for a reason of the server's own, no
 * process of theirs may be left: it would write while the app closes, or
 * hold the database file a restore is about to replace (on Windows, a file
 * someone holds can't be replaced).
 */

const SERVER = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../server/src',
).replaceAll('\\', '/')

/** Runs `code` with the server's heavy jobs and a new database; its answer. */
async function withHeavyJobs(code: string): Promise<unknown> {
  const folder = makeTempDir('church-hub-heavy-jobs-')
  try {
    const { stdout } = await promisify(execFile)(
      'bun',
      [
        '-e',
        `const { initializeDatabase } = await import('${SERVER}/db/index.ts')
        const { listHeavyJobs, runHeavyJob, stopHeavyJobs, withHeavyJobsPaused } = await import('${SERVER}/service/heavy-work/runHeavyJob.ts')
        await initializeDatabase()
        const isAlive = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }
        const answer = (value) => { console.log('ANSWER ' + JSON.stringify(value)); process.exit(0) }
        ${code}`,
      ],
      {
        env: {
          ...process.env,
          CHURCH_HUB_DATA_DIR: folder,
          DATABASE_PATH: join(folder, 'app.db'),
        },
        timeout: 60_000,
      },
    )
    return JSON.parse(/^ANSWER (.*)$/m.exec(stdout)?.[1] ?? 'null')
  } finally {
    removeTempDir(folder)
  }
}

test('a job stopped because the app closes is not started again', async () => {
  // Longer than the wait before a crashed job's next try.
  const jobs = await withHeavyJobs(`
    void runHeavyJob('database-checkpoint', null).catch(() => {})
    const [{ pid }] = listHeavyJobs()
    stopHeavyJobs()
    setTimeout(() => answer(listHeavyJobs().map((job) => ({ next: job.pid, first: isAlive(pid) }))), 1500)`)
  expect(jobs).toEqual([{ next: null, first: false }])
})

test('a restore waits for a helper that just ended its job', async () => {
  const isAlive = await withHeavyJobs(`
    const job = runHeavyJob('database-checkpoint', null)
    const [{ pid }] = listHeavyJobs()
    await job
    await withHeavyJobsPaused(async () => answer(isAlive(pid)))`)
  expect(isAlive).toBe(false)
})
