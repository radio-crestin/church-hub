import { type APIRequestContext, expect } from '@playwright/test'

import { answerOf } from './answer-of'
import type { ExtraServer } from '../extra-server'

export interface RunningJob {
  job: string
  pid: number | null
  attempt: number
}

/** The heavy jobs at work now, with the process of each. */
export const runningJobs = async (api: APIRequestContext) =>
  answerOf<RunningJob[]>(await api.get('/api/heavy-jobs'))

/**
 * Sends a signal (SIGKILL: as if it crashed) to the process of a job's try,
 * once it has one and `isHalfway`.
 */
export async function breakJob(
  api: APIRequestContext,
  name: string,
  {
    attempt = 1,
    signal = 'SIGKILL',
    isHalfway = () => true,
  }: {
    attempt?: number
    signal?: NodeJS.Signals
    isHalfway?: () => boolean
  } = {},
): Promise<void> {
  /** What it was seen doing, for a job that ended before it could be broken. */
  const seen = new Set<string>()
  await expect
    .poll(
      async () => {
        const running = (await runningJobs(api)).find((run) => run.job === name)
        const reached = running?.pid != null && isHalfway()
        seen.add(
          running
            ? `try ${running.attempt}, ${reached ? '' : 'not '}half way`
            : 'not at work',
        )
        if (!running?.pid || !reached || running.attempt !== attempt)
          return [...seen].join('; ')
        process.kill(running.pid, signal)
        return 'broken'
      },
      { timeout: 120_000, intervals: [5] },
    )
    .toBe('broken')
}

/** How often the server says it stopped this job and started it again. */
export const timesStopped = (server: ExtraServer, name: string) =>
  server.log
    .split('\n')
    .filter((line) => line.includes(`${name} `) && /\(try \d of 3\)/.test(line))
    .length
