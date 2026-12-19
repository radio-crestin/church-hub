import { join } from 'node:path'

import { isBackupFile } from './constants'
import { getLocalBackupDir } from './localBackup'
import {
  type FoundUserFile,
  findUserFiles,
  type UserFolder,
} from '../../utils/findUserFiles'
import { userHome } from '../../utils/userHome'

/** Where an exported copy of Church Hub's data goes: Documents/Church Hub/Backups. */
export function appDataExportFolder(): UserFolder {
  return {
    key: 'church-hub',
    path: join(userHome(), 'Documents', 'Church Hub', 'Backups'),
  }
}

/**
 * Church Hub data backups on this computer, newest first: the local backup
 * folder (`backups`, when one is set), the exported copies, Downloads and
 * the Desktop. Each by id and folder; the path stays with the service.
 */
export async function findAppDataFiles(): Promise<FoundUserFile[]> {
  const backups = await getLocalBackupDir()
  const home = userHome()
  return findUserFiles(
    [
      ...(backups ? [{ key: 'backups', path: backups }] : []),
      appDataExportFolder(),
      { key: 'downloads', path: join(home, 'Downloads') },
      { key: 'desktop', path: join(home, 'Desktop') },
    ],
    isBackupFile,
  )
}
