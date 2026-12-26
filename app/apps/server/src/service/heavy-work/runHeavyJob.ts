import { randomUUID } from 'node:crypto'

import { HeavyJobError, HeavyJobStoppedError } from './errors'
import { type Helper, startHelper } from './startHelper'
import { type HelperListener, superviseHelper } from './superviseHelper'
import type { HeavyJobName } from './types'
import { getRequestActor } from '../../db/actingUser'
import { getRawDatabase } from '../../db/connection'
import { writeSoon } from '../../db/writeSoon'
import { createLogger } from '../../utils/logger'
import { heldKeys } from '../secret-store/keyRing'

const logger = createLogger('heavy-work')

/** A job that hung or crashed this often isn't started again by itself. */
const TRIES = 3
const TRY_AGAIN_AFTER_MS = 500
/**
 * What someone asked of the library they had: never done to the one a
 * restore puts in its place, where the same ids are other songs.
 */
const FOR_THIS_LIBRARY: ReadonlySet<HeavyJobName> = new Set<HeavyJobName>([
  'songs-import',
  'songs-delete',
  'bible-import',
  'bible-delete',
  'database-import',
  'factory-reset',
])

export interface HeavyJobOptions extends Partial<HelperListener> {
  /** Stops it for good: `runHeavyJob` rejects with the signal's reason. */
  signal?: AbortSignal
  /** Its helper waits this long for another such job (one that reads much to start). */
  keepMs?: number
}

export interface RunningHeavyJob {
  job: HeavyJobName
  pid: number | null
  /** Which try this is, from 1. */
  attempt: number
  startedAt: number
}

interface Run extends RunningHeavyJob {
  helper: Helper | null
}

const runs = new Set<Run>()
/** Every helper whose process isn't gone: at work, kept, or told to end. */
const helpers = new Set<Helper>()
const idle = new Map<HeavyJobName, { helper: Helper; end: () => void }>()
/** While a restore replaces the database, no job runs. */
let paused: Promise<void> | null = null
/** How many restores there were: another number, another library. */
let restores = 0
/** The server ends: no job starts any more. */
let isEnding = false

/** The heavy jobs at work now. */
export const listHeavyJobs = (): RunningHeavyJob[] =>
  [...runs].map(({ job, pid, attempt, startedAt }) => ({
    job,
    pid,
    attempt,
    startedAt,
  }))

function newHelper(): Helper {
  const helper = startHelper()
  helpers.add(helper)
  void helper.exited.then(() => {
    helpers.delete(helper)
    for (const [job, kept] of idle) if (kept.helper === helper) idle.delete(job)
  })
  return helper
}

function takeIdle(job: HeavyJobName): Helper | null {
  const kept = idle.get(job)
  if (!kept) return null
  idle.delete(job)
  return kept.helper
}

function keepIdle(job: HeavyJobName, helper: Helper, ms: number): void {
  takeIdle(job)?.end()
  const end = () => {
    if (idle.get(job)?.helper === helper) idle.delete(job)
    helper.end()
  }
  idle.set(job, { helper, end })
  setTimeout(() => {
    if (idle.get(job)?.helper === helper) end()
  }, ms).unref()
}

/**
 * Runs a heavy job in a process of its own (heavyJobs.ts), below the
 * server's priority: whatever it does, slides, pages and other jobs go on.
 * One that hangs or crashes is stopped and started again, going on where it
 * was (HeavyWork.once), up to TRIES times. Rejects with the job's own error
 * (HeavyJobError), or a HeavyJobStoppedError.
 */
export async function runHeavyJob<Result>(
  job: HeavyJobName,
  task: unknown,
  options: HeavyJobOptions = {},
): Promise<Result> {
  const { signal, keepMs } = options
  const jobId = randomUUID()
  const actor = getRequestActor()
  // Asked for while one is under way: of the library that goes.
  const library = paused ? restores - 1 : restores
  const run: Run = {
    job,
    pid: null,
    attempt: 0,
    startedAt: Date.now(),
    helper: null,
  }
  const stop = () => run.helper?.stop()
  signal?.addEventListener('abort', stop, { once: true })
  runs.add(run)
  try {
    for (;;) {
      while (paused) await paused
      signal?.throwIfAborted()
      // Not a failure to tell or save: nobody waits for the answer any more.
      if (isEnding) return await new Promise<never>(() => {})
      if (library !== restores && FOR_THIS_LIBRARY.has(job)) {
        throw new HeavyJobStoppedError(job)
      }
      run.attempt++
      const helper = takeIdle(job) ?? newHelper()
      run.helper = helper
      run.pid = helper.pid
      const end = await superviseHelper(
        helper,
        { type: 'run', jobId, job, task, actor, keys: heldKeys() },
        {
          onRest: () => ({ background: false, serviceInProgress: false }),
          ...options,
        },
      )
      run.helper = null
      run.pid = null
      if (end.type !== 'stopped') {
        if (keepMs && !paused) keepIdle(job, helper, keepMs)
        else helper.end()
        if (end.type === 'done') return end.result as Result
        throw new HeavyJobError(end.failure)
      }
      signal?.throwIfAborted()
      // Stopped for a restore or the server's end, not by a fault: this try
      // doesn't count.
      if (paused || isEnding) {
        run.attempt--
        continue
      }
      logger.error(`${job} ${end.why} (try ${run.attempt} of ${TRIES})`)
      if (run.attempt >= TRIES) throw new HeavyJobStoppedError(job)
      await Bun.sleep(TRY_AGAIN_AFTER_MS * run.attempt)
    }
  } finally {
    signal?.removeEventListener('abort', stop)
    runs.delete(run)
    writeSoon(`heavy-job-steps-${jobId}`, () => {
      getRawDatabase()
        .query('DELETE FROM heavy_job_steps WHERE job_id = ?')
        .run(jobId)
    })
  }
}

/** Stops every helper; each lets go of app.db once its process is gone. */
function stopHelpers(): Promise<unknown> {
  idle.clear()
  for (const helper of helpers) helper.stop()
  return Promise.all([...helpers].map((helper) => helper.exited))
}

/**
 * Stops the heavy jobs while `replace` swaps the database file (a restore):
 * their own connections would keep the old one open. They start again after.
 */
export async function withHeavyJobsPaused<T>(
  replace: () => Promise<T>,
): Promise<T> {
  while (paused) await paused
  let goOn = () => {}
  paused = new Promise((resolve) => {
    goOn = resolve
  })
  restores++
  try {
    await stopHelpers()
    return await replace()
  } finally {
    paused = null
    goOn()
  }
}

/** The server ends: its helpers with it, even one that hangs, for good. */
export function stopHeavyJobs(): void {
  isEnding = true
  void stopHelpers()
}
