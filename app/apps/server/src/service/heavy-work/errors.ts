import type { HeavyJobFailure, HeavyJobName } from './types'

/** A heavy job that failed on its own: the message is the error's it threw. */
export class HeavyJobError extends Error {
  constructor(readonly failure: HeavyJobFailure) {
    super(failure.message)
    this.name = failure.name
  }
}

/** The code pages show for a job stopped too often: it hung, or crashed. */
export const HEAVY_JOB_STOPPED = 'heavy_job_stopped'

/** A heavy job that hung or crashed every time it was started. */
export class HeavyJobStoppedError extends Error {
  constructor(job: HeavyJobName) {
    super(HEAVY_JOB_STOPPED)
    this.name = 'HeavyJobStoppedError'
    this.cause = job
  }
}
