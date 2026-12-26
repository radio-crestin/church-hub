/** The code the app explains (features/backup/backupCheckFailed.ts). */
export const BACKUP_CHECK_FAILED = 'backup_check_failed'

/**
 * A backup copy that is unreadable or fails SQLite's check: the backup is
 * not kept nor uploaded. Its message is its code; what was wrong is logged
 * where it is found.
 */
export class BackupCheckError extends Error {
  constructor() {
    super(BACKUP_CHECK_FAILED)
    this.name = 'BackupCheckError'
  }
}
