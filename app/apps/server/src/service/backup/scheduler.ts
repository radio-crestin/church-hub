import { getBackupConfig, upsertBackupConfig } from './backupConfig'
import { runScheduledCloudBackupIfDue } from './cloud'
import { getDriveAuth } from './driveAuthStore'
import { runLocalBackup } from './localBackup'
import { noteBackup } from './noteBackup'
import { uploadBackup } from './uploadBackup'
import { createLogger } from '../../utils/logger'
import { mayRun } from '../automations/gate/mayRun'
import { DRIVE_BACKUP } from '../automations/providers/backupKeys'
import { serviceInProgress } from '../heavy-work/serviceInProgress'

const logger = createLogger('backup')

/** How often the scheduler wakes to check whether a backup is due (sooner in a spec). */
const CHECK_INTERVAL_MS =
  Number(process.env.CHURCH_HUB_BACKUP_CHECK_MS) || 15 * 60 * 1000

let timer: ReturnType<typeof setInterval> | null = null
let isRunning = false

/**
 * Runs the automatic backups that are due: auto-backup is on, and the
 * interval has passed since the last one that went well, each kind by its
 * own. One that failed is tried again at the next check. Guards against
 * overlapping runs.
 */
export async function runScheduledBackupIfDue(): Promise<void> {
  if (isRunning) return

  const config = await getBackupConfig()
  if (!config.autoBackupEnabled) return
  if (!mayRun('background', DRIVE_BACKUP)) return

  const intervalMs = config.intervalHours * 60 * 60 * 1000
  const isDue = (lastAt: number | null) =>
    Date.now() - (lastAt ?? 0) >= intervalMs

  isRunning = true
  try {
    // The local copy runs first and independently: it needs no network and no
    // Google account, so a Drive failure must not cost the operator their
    // scheduled local backup.
    if (config.localBackupPath && isDue(config.lastLocalBackupAt)) {
      logger.info('Running scheduled local backup...')
      const localResult = await runLocalBackup({ scheduled: true })
      if (localResult.success) {
        logger.info(`Scheduled local backup completed: ${localResult.path}`)
        noteBackup(DRIVE_BACKUP, null)
      } else {
        logger.warning(`Scheduled local backup failed: ${localResult.error}`)
        noteBackup(DRIVE_BACKUP, localResult.error ?? 'unknown')
      }
    }

    // Not connected to Drive, its backups are off: no failure to report.
    if (!isDue(config.lastBackupAt) || !(await getDriveAuth())) return
    logger.info('Running scheduled backup...')
    const result = await uploadBackup({ scheduled: true })
    if (result.success) {
      await upsertBackupConfig({ lastBackupAt: Date.now() })
      logger.info(`Scheduled backup completed: ${result.fileName}`)
      noteBackup(DRIVE_BACKUP, null)
    } else {
      logger.warning(`Scheduled backup failed: ${result.error}`)
      noteBackup(DRIVE_BACKUP, result.error ?? 'unknown')
    }
  } finally {
    isRunning = false
  }
}

/**
 * Starts the periodic auto-backup scheduler. Idempotent — calling twice keeps a
 * single timer. `unref()` lets the process exit without waiting on the timer.
 */
export function startBackupScheduler(): void {
  if (timer) return
  timer = setInterval(() => {
    // One that is due waits for the first check after the service.
    if (serviceInProgress()) return
    void runScheduledBackupIfDue()
    // Church Hub Cloud keeps its own schedule (cloud/cloudBackupSchedule).
    void runScheduledCloudBackupIfDue()
  }, CHECK_INTERVAL_MS)
  timer.unref?.()
  logger.info('Backup scheduler started')
}

/** Stops the scheduler (used in tests / shutdown). */
export function stopBackupScheduler(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}
