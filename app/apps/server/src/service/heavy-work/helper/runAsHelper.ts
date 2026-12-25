// First: a job's imports may reach werift (see reflectMetadata.ts).
import '../../../reflectMetadata'

import os from 'node:os'

import { createWork } from './createWork'
import { closeDatabase } from '../../../db'
import { runAsRequest, setRequestActor } from '../../../db/actingUser'
import { saveThrough } from '../../../db/writeTurns'
import { holdKeys } from '../../secret-store/keyRing'
import { asFailure } from '../asFailure'
import { HEAVY_JOBS } from '../heavyJobs'
import type { FromHelper, ToHelper } from '../types'

const tell = (message: FromHelper) => process.send?.(message)

/** The computer's other programs go first, the server with the slides too. */
function givesWay(): void {
  try {
    os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL)
  } catch {
    // Not allowed here: the job runs like any other program.
  }
}

/**
 * Serves the server that started this process: runs the jobs it sends, one
 * at a time, until it lets go of the channel (or is gone).
 */
export async function runAsHelper(): Promise<never> {
  givesWay()
  const { work, answer, startJob } = createWork(tell)
  saveThrough(work.write)

  const run = async ({
    jobId,
    job,
    task,
    actor,
    keys,
  }: Extract<ToHelper, { type: 'run' }>) => {
    try {
      const perform = await HEAVY_JOBS[job]()
      holdKeys(keys)
      startJob(jobId)
      const result = await runAsRequest(async () => {
        setRequestActor(actor)
        return perform(task as never, work)
      })
      tell({ type: 'done', result })
    } catch (error) {
      tell({ type: 'failed', failure: asFailure(error) })
    }
  }
  process.on('message', (message: ToHelper) => {
    if (message.type === 'run') void run(message)
    else answer(message)
  })
  await new Promise<void>((resolve) => {
    process.on('disconnect', resolve)
    tell({ type: 'ready' })
  })
  try {
    closeDatabase()
  } finally {
    process.exit(0)
  }
}
