import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import { appDataExportFolder, findAppDataFiles } from './appDataFiles'
import { buildBackupFileName } from './constants'
import type { UserFile } from '../../utils/findUserFiles'
import { withoutPath } from '../../utils/findUserFiles'
import { checkpointAndExport } from '../database/database'

export type ExportAppDataResult =
  | { success: true; file: UserFile }
  | { success: false; error: string }

/**
 * Saves a copy of Church Hub's whole database (songs, programs, settings,
 * the mixer's snapshots, backups and changes) as one backup file in
 * Documents/Church Hub/Backups, to keep elsewhere or move to another
 * computer; it restores like any backup. AI Mixing: app_data_backup_export.
 */
export async function exportAppData(): Promise<ExportAppDataResult> {
  const folder = appDataExportFolder()
  await mkdir(folder.path, { recursive: true })
  const name = buildBackupFileName(process.env.APP_VERSION || 'dev')
  const result = await checkpointAndExport(join(folder.path, name))
  if (!result.success) {
    return { success: false, error: result.error ?? 'export_failed' }
  }
  const file = (await findAppDataFiles()).find(
    (found) => found.id === `${folder.key}/${name}`,
  )
  return file
    ? { success: true, file: withoutPath(file) }
    : { success: false, error: 'export_failed' }
}
