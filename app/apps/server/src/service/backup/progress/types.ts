export type BackupTarget = 'cloud' | 'drive' | 'local'

/** What a backup or a restore is doing now; the app words each. */
export type BackupStep =
  | 'copying'
  | 'checking'
  | 'preparing'
  | 'encrypting'
  | 'uploading'
  | 'saving'
  | 'audio'
  | 'downloading'
  | 'unpacking'
  | 'restoring'

/** The backup or restore under way, or the last one since the server started. */
export interface BackupJob {
  id: string
  kind: 'backup' | 'restore'
  target: BackupTarget
  /** Started by the schedule, not by someone. */
  scheduled: boolean
  status: 'running' | 'done' | 'failed'
  step: BackupStep
  /** 0-100, of the whole job; never goes back. */
  percent: number
  /** The step's own bytes, when it knows them (an upload, a download). */
  bytes?: { done: number; total: number }
  /** Why it failed: a code the app explains, or the system's own message. */
  error?: string
  /** Numbers the app shows with the error (a quota refusal's bytes). */
  errorDetails?: Record<string, number>
  /** A local backup was saved, but not its recordings' audio. */
  audioFailed?: boolean
  startedAt: number
  finishedAt: number | null
}

/** Says where the job is: the step, and how much of it is done when known. */
export type ReportBackupProgress = (
  step: BackupStep,
  progress?: { done: number; total: number; inBytes?: boolean },
) => void
