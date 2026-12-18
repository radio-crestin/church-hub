import { copyFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { findAppDataFiles } from './appDataFiles'
import { getLocalBackupDir } from './localBackup'
import { createLogger } from '../../utils/logger'

const logger = createLogger('backup')

export type ImportAppDataResult =
  | { success: true; fileName: string }
  | { success: false; error: string }

/**
 * Adds a backup file found on this computer (an exported copy, one in
 * Downloads or on the Desktop), by its id from findAppDataFiles, to the
 * local backup folder, so it is listed and restored like the others. It
 * replaces nothing: restoring it is its own step. A file of that name
 * already there is left as it is.
 * AI Mixing: app_data_backup_import.
 */
export async function importAppDataFile(
  fileId: string,
): Promise<ImportAppDataResult> {
  const dir = await getLocalBackupDir()
  if (!dir) return { success: false, error: 'no_local_path' }
  const file = (await findAppDataFiles()).find((found) => found.id === fileId)
  if (!file) return { success: false, error: 'not_found' }
  if (file.folder === 'backups') return { success: true, fileName: file.name }
  const destination = join(dir, file.name)
  const taken = await stat(destination).then(
    () => true,
    () => false,
  )
  if (taken) return { success: false, error: 'already_exists' }
  await copyFile(file.path, destination)
  logger.info(`Backup added to the local folder: ${file.name}`)
  return { success: true, fileName: file.name }
}
