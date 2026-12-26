import { recordBackupOutcome } from './recordBackupOutcome'
import type { BackupJob, BackupStep, ReportBackupProgress } from './types'
import { broadcastBackupJob } from '../../../websocket'
import { BackupCheckError } from '../BackupCheckError'
import { CloudBackupError } from '../cloud/CloudBackupError'

/** The pages hear of the progress this often, and of each new step at once. */
const TELL_EVERY_MS = 250

let current: BackupJob | null = null

/** The backup or restore under way, or the last one since the server started. */
export const getBackupJob = (): BackupJob | null => current

interface BackupJobInput {
  kind: BackupJob['kind']
  target: BackupJob['target']
  scheduled?: boolean
  /** Its steps in order, each with its share of the time the whole takes. */
  steps: Partial<Record<BackupStep, number>>
}

/** What a job that answers with a result, instead of throwing, says of its outcome. */
interface JobResult {
  success?: boolean
  error?: string
  audioError?: string
  /** A restore left the server without a database: only a restart brings one back. */
  requiresRestart?: boolean
}

/**
 * Runs a backup or a restore as the server's one job: every page shows its
 * progress (broadcastBackupJob, GET /api/backup/job) wherever it was
 * started, and its outcome goes in the notifications. A failure is a throw,
 * or a result whose `success` is false. Another asked for meanwhile gets
 * `onBusy`'s answer and changes nothing.
 */
export async function runBackupJob<T>(
  { kind, target, scheduled = false, steps }: BackupJobInput,
  work: (report: ReportBackupProgress) => Promise<T>,
  onBusy: () => T,
): Promise<T> {
  if (current?.status === 'running') return onBusy()
  const order = Object.keys(steps) as BackupStep[]
  const share = (step: BackupStep) => steps[step] ?? 0
  const whole = order.reduce((sum, step) => sum + share(step), 0)
  const startedAt = Date.now()
  const job: BackupJob = {
    id: `${kind}:${target}:${startedAt}`,
    kind,
    target,
    scheduled,
    status: 'running',
    step: order[0] as BackupStep,
    percent: 0,
    startedAt,
    finishedAt: null,
  }
  current = job
  broadcastBackupJob(job)

  let telling: ReturnType<typeof setTimeout> | undefined
  const tell = () => {
    clearTimeout(telling)
    telling = undefined
    broadcastBackupJob(job)
  }
  const finish = async (outcome: Partial<BackupJob>) => {
    Object.assign(job, { ...outcome, bytes: undefined, finishedAt: Date.now() })
    tell()
    await recordBackupOutcome(job)
  }
  const report: ReportBackupProgress = (step, progress) => {
    const before = order
      .slice(0, order.indexOf(step))
      .reduce((sum, earlier) => sum + share(earlier), 0)
    const done = progress?.total
      ? Math.min(1, progress.done / progress.total)
      : 0
    const percent = Math.floor(((before + share(step) * done) / whole) * 100)
    const isNewStep = step !== job.step
    job.step = step
    job.percent = Math.max(job.percent, Math.min(99, percent))
    job.bytes = progress?.inBytes
      ? { done: progress.done, total: progress.total }
      : undefined
    if (isNewStep) tell()
    else telling ??= setTimeout(tell, TELL_EVERY_MS)
  }

  try {
    const result = await work(report)
    const { success, error, audioError, requiresRestart } = (result ??
      {}) as JobResult
    await finish(
      success === false
        ? {
            status: 'failed',
            error: requiresRestart ? 'restart_needed' : error || 'unknown',
          }
        : { status: 'done', percent: 100, audioFailed: Boolean(audioError) },
    )
    return result
  } catch (error) {
    // Only a code: any other message may hold a presigned URL or a token,
    // and the notifications keep it.
    const isCoded =
      error instanceof CloudBackupError || error instanceof BackupCheckError
    await finish({
      status: 'failed',
      error: isCoded ? error.message : 'unknown',
      errorDetails:
        error instanceof CloudBackupError ? error.details : undefined,
    })
    throw error
  }
}
