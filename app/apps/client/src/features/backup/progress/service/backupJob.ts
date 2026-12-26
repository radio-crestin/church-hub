import { fetcher } from '~/utils/fetcher'

/** Not under ['backup']: the socket keeps it, no backup action re-reads it. */
export const BACKUP_JOB_QUERY_KEY = ['backupJob'] as const

export type BackupTarget = 'cloud' | 'drive' | 'local'
export type BackupKind = 'backup' | 'restore'

export type BackupStep =
  | 'copying'
  | 'preparing'
  | 'checking'
  | 'encrypting'
  | 'uploading'
  | 'saving'
  | 'audio'
  | 'downloading'
  | 'unpacking'
  | 'restoring'

/** How a backup or a restore ended, as the notifications keep it. */
export interface BackupOutcome {
  kind: BackupKind
  target: BackupTarget
  scheduled: boolean
  status: 'done' | 'failed'
  error?: string
  errorDetails?: Record<string, number>
  /** The backup was saved, but not the recordings' audio. */
  audioFailed?: boolean
}

/** The backup or restore under way, or the server's last one (its BackupJob). */
export interface BackupJob extends Omit<BackupOutcome, 'status'> {
  id: string
  status: 'running' | 'done' | 'failed'
  step: BackupStep
  percent: number
  bytes?: { done: number; total: number }
  startedAt: number
  finishedAt: number | null
}

export async function getBackupJob(): Promise<BackupJob | null> {
  const res = await fetcher<{
    data?: { job: BackupJob | null }
    error?: string
  }>('/api/backup/job', { cache: 'no-store' })
  if (!res.data) throw new Error(res.error || 'request_failed')
  return res.data.job
}
