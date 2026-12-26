import { copyFile, unlink } from 'node:fs/promises'

import { backupTempPath } from './backupTempPath'
import { exportBackupCopy } from './exportBackupCopy'
import type { ReportBackupProgress } from './progress/types'

/**
 * Saves a backup to a file on this computer (a local backup, an export):
 * the database with its secrets sealed with this computer's key, without
 * the chat (exportBackupCopy). The copy is cleaned in a temp file next to
 * the database and copied to `destination` only then, so a USB stick or a
 * network share never holds a half-cleaned file, nor has SQLite write there.
 */
export async function saveBackupCopy(
  destination: string,
  report: ReportBackupProgress = () => {},
): Promise<void> {
  const tempPath = backupTempPath('backup-copy', 'db')
  try {
    await exportBackupCopy(tempPath, { keepSecrets: true }, report)
    report('saving')
    await copyFile(tempPath, destination)
  } finally {
    await unlink(tempPath).catch(() => {})
  }
}
