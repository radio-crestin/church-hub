/**
 * A backup copy that is unreadable or fails SQLite's check: the backup is
 * not kept nor uploaded. Its message is the code the app explains
 * (`backup_check_failed`); what was wrong is logged where it is found.
 */
export class BackupCheckError extends Error {
  constructor() {
    super('backup_check_failed')
    this.name = 'BackupCheckError'
  }
}
