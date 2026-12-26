import { unlink } from 'node:fs/promises'
import type { drive_v3 } from 'googleapis'

import { backupTempPath } from './backupTempPath'
import { downloadBackupToTemp } from './downloadBackupToTemp'
import { getDriveAuth, storeDriveAuth } from './driveAuthStore'
import { getDriveService, isInsufficientScopeError } from './getDriveService'
import { importKeepingSignIns } from './importKeepingSignIns'
import { runBackupJob } from './progress/runBackupJob'
import type { ReportBackupProgress } from './progress/types'
import { createLogger } from '../../utils/logger'
import { dismissResetFeature } from '../secret-store/stored-secrets'

const logger = createLogger('backup')

export interface RestoreBackupResult {
  success: boolean
  message: string
  requiresRestart: boolean
  requiresReconnect?: boolean
  error?: string
}

/**
 * Downloads a backup from the user's Google Drive app-data folder and restores
 * it, replacing the current database.
 *
 * The downloaded file is streamed to a temp file and then handed to
 * `importKeepingSignIns`: `importDatabase` validates the SQLite header, backs
 * up the current database, swaps the file and reinitializes the connection
 * (auto-rolling back on failure), and the users keep their sign-ins. The
 * backup holds no other sign-in or key (withoutSecrets). This PC stays
 * signed in to Drive as it was.
 */
export async function restoreBackup(
  fileId: string,
): Promise<RestoreBackupResult> {
  const drive = await getDriveService()
  if (!drive) {
    return {
      success: false,
      message: 'Not connected to Google Drive',
      requiresRestart: false,
      error: 'not_connected',
    }
  }

  return runBackupJob<RestoreBackupResult>(
    {
      kind: 'restore',
      target: 'drive',
      steps: { downloading: 75, restoring: 25 },
    },
    (report) => restoreFromDrive(drive, fileId, report),
    () => ({
      success: false,
      message: 'Another backup or restore is running',
      requiresRestart: false,
      error: 'busy',
    }),
  )
}

async function restoreFromDrive(
  drive: drive_v3.Drive,
  fileId: string,
  report: ReportBackupProgress,
): Promise<RestoreBackupResult> {
  const tempPath = backupTempPath('backup-restore', 'db')

  try {
    await downloadBackupToTemp(drive, fileId, tempPath, (done, total) =>
      report('downloading', { done, total, inBytes: true }),
    )
    report('restoring')

    logger.info(`Downloaded backup ${fileId}, restoring database`)
    const signedIn = await getDriveAuth()
    const result = await importKeepingSignIns(tempPath, (done, total) =>
      report('restoring', { done, total }),
    )
    if (signedIn) {
      await storeDriveAuth({
        ...signedIn,
        expiresAt: signedIn.expiresAt.getTime(),
        email: signedIn.email ?? undefined,
      })
      dismissResetFeature('google-drive')
    }
    return {
      success: result.success,
      message: result.message,
      requiresRestart: result.requiresRestart,
      error: result.error,
    }
  } catch (error) {
    if (isInsufficientScopeError(error)) {
      return {
        success: false,
        message: 'Google Drive access needs to be reconnected',
        requiresRestart: false,
        requiresReconnect: true,
        error: 'insufficient_scope',
      }
    }
    const message = error instanceof Error ? error.message : 'Unknown error'
    logger.error(`Restore failed: ${message}`)
    return {
      success: false,
      message: 'Failed to restore backup',
      requiresRestart: false,
      error: message,
    }
  } finally {
    await unlink(tempPath).catch(() => {})
  }
}
