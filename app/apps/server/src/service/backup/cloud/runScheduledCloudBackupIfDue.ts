import { readCloudBackupCredential } from './cloudBackupCredential'
import { getCloudBackupSchedule } from './cloudBackupSchedule'
import { logSafeError } from './logSafeError'
import { uploadCloudBackup } from './uploadCloudBackup'
import { createLogger } from '../../../utils/logger'
import { mayRun } from '../../automations/gate/mayRun'
import { CLOUD_BACKUP } from '../../automations/providers/backupKeys'
import { noteBackup } from '../noteBackup'

const logger = createLogger('backup')

/**
 * Backs up to Church Hub Cloud when automatic cloud backups are on, this
 * PC is signed in and the interval has passed since the last one. A
 * failure is logged and tried again at the next check.
 */
export async function runScheduledCloudBackupIfDue(): Promise<void> {
  const schedule = getCloudBackupSchedule()
  if (!schedule.autoBackupEnabled || !readCloudBackupCredential()) return
  const intervalMs = schedule.intervalHours * 60 * 60 * 1000
  if (!mayRun('background', CLOUD_BACKUP)) return
  if (Date.now() - (schedule.lastBackupAt ?? 0) < intervalMs) return
  try {
    logger.info('Running scheduled cloud backup...')
    await uploadCloudBackup({ scheduled: true })
    noteBackup(CLOUD_BACKUP, null)
  } catch (error) {
    const code = logSafeError(error)
    logger.warning(`Scheduled cloud backup failed: ${code}`)
    noteBackup(CLOUD_BACKUP, String(code))
  }
}
