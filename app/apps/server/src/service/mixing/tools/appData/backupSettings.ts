import type { BackupConfig } from '../../../backup'

/** The backup settings as an agent sees them: whether a folder is set, never its path. */
export function backupSettings({ localBackupPath, ...settings }: BackupConfig) {
  return { ...settings, folderSet: localBackupPath !== null }
}
