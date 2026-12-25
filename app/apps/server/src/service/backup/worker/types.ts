import type { BackupStep, ReportBackupProgress } from '../progress/types'

/** The heavy parts of a backup or a restore, each done on a thread of its own. */
export type BackupTask =
  /** The live database, copied as it is at one moment (snapshotDatabase). */
  | { type: 'snapshot'; databasePath: string; path: string }
  /** That copy without the chat (nor the secrets), compacted and checked (cleanCopy). */
  | { type: 'clean'; rawPath: string; path: string; keepSecrets: boolean }
  /** That copy split and encrypted for Church Hub Cloud (packCloudCopy). */
  | {
      type: 'cloud-pack'
      plainPath: string
      userPath: string
      key: Uint8Array
      keyVersion: number
    }
  /** A cloud backup's downloaded files, back to one database (unpackCloudCopy). */
  | {
      type: 'cloud-unpack'
      sealedPath: string
      sha256: string
      plainPath: string
      key: Uint8Array
      keyVersion: number
      blobs: { hash: string; path: string }[]
    }

export type TaskOf<T extends BackupTask['type']> = Extract<
  BackupTask,
  { type: T }
>

/** What the thread needs to say how far it is. */
export interface TaskProgress {
  report: ReportBackupProgress
  /**
   * SQLite writes the file at `path` in one long step, silent until it ends:
   * the server measures the file meanwhile, against the `bytes` expected.
   */
  growing: (step: BackupStep, path: string, bytes: number) => void
}

/** A failure as it crosses the threads. */
export interface TaskFailure {
  message: string
  /** Of a CloudBackupError, to make it one again. */
  status?: number
}

export type TaskMessage =
  | { type: 'progress'; args: Parameters<ReportBackupProgress> }
  | { type: 'growing'; step: BackupStep; path: string; bytes: number }
  | { type: 'done'; result: unknown }
  | { type: 'failed'; failure: TaskFailure }
