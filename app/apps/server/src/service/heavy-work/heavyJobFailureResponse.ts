import {
  HEAVY_JOB_STOPPED,
  HeavyJobError,
  HeavyJobStoppedError,
} from './errors'

/**
 * What a page hears when its heavy job failed: `heavy_job_stopped` when it
 * hung or crashed (it may be tried again), else the job's own message.
 */
export function heavyJobFailureResponse(error: unknown): Response {
  if (error instanceof HeavyJobStoppedError) {
    return Response.json({ error: HEAVY_JOB_STOPPED }, { status: 503 })
  }
  const status =
    error instanceof HeavyJobError ? error.failure.details.status : undefined
  const message = error instanceof Error ? error.message : String(error)
  return Response.json(
    { error: message },
    { status: typeof status === 'number' ? status : 500 },
  )
}
