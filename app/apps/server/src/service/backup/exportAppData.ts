import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import { appDataExportFolder, findAppDataFiles } from './appDataFiles'
import { buildBackupFileName } from './constants'
import { saveBackupCopy } from './saveBackupCopy'
import type { UserFile } from '../../utils/findUserFiles'
import { withoutPath } from '../../utils/findUserFiles'
import { createLogger } from '../../utils/logger'

const logger = createLogger('backup')

export type ExportAppDataResult =
  | { success: true; file: UserFile }
  | { success: false; error: string }

/**
 * Saves a copy of Church Hub's whole database (songs, programs, settings,
 * the mixer's snapshots, backups and changes; without the chat, as every
 * backup on this computer: saveBackupCopy) as one backup file in
 * Documents/Church Hub/Backups, to keep elsewhere or move to another
 * computer; it restores like any backup. AI Mixing: app_data_backup_export.
 */
export async function exportAppData(): Promise<ExportAppDataResult> {
  const folder = appDataExportFolder()
  await mkdir(folder.path, { recursive: true })
  const name = buildBackupFileName(process.env.APP_VERSION || 'dev')
  try {
    await saveBackupCopy(join(folder.path, name))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    logger.error(`App data export failed: ${message}`)
    return { success: false, error: message }
  }
  const file = (await findAppDataFiles()).find(
    (found) => found.id === `${folder.key}/${name}`,
  )
  return file
    ? { success: true, file: withoutPath(file) }
    : { success: false, error: 'export_failed' }
}
