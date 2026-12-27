import { CLOUD_BACKUP, DRIVE_BACKUP } from './backupKeys'
import { getBackupConfig, upsertBackupConfig } from '../../backup/backupConfig'
import { readCloudBackupCredential } from '../../backup/cloud/cloudBackupCredential'
import {
  getCloudBackupSchedule,
  updateCloudBackupSchedule,
} from '../../backup/cloud/cloudBackupSchedule'
import { getDriveAuth } from '../../backup/driveAuthStore'
import type { AutomationDraft, AutomationProvider } from '../list/types'

/** The automatic backups, once there is somewhere to put them. */
export const backupProvider: AutomationProvider = {
  kind: 'backup',
  type: 'background',
  view: ['settings.view'],
  change: 'settings.edit',
  onlyHere: true,
  list: async () => {
    const config = await getBackupConfig()
    const cloud = getCloudBackupSchedule()
    const drafts: AutomationDraft[] = []
    if (config.localBackupPath || (await getDriveAuth())) {
      drafts.push({
        key: DRIVE_BACKUP,
        what: { kind: 'driveBackup', everyHours: config.intervalHours },
        enabled: config.autoBackupEnabled,
        problems: [],
      })
    }
    if (readCloudBackupCredential()) {
      drafts.push({
        key: CLOUD_BACKUP,
        what: { kind: 'cloudBackup', everyHours: cloud.intervalHours },
        enabled: cloud.autoBackupEnabled,
        problems: [],
      })
    }
    return drafts
  },
  setEnabled: async (key, autoBackupEnabled) => {
    if (key === CLOUD_BACKUP) updateCloudBackupSchedule({ autoBackupEnabled })
    else await upsertBackupConfig({ autoBackupEnabled })
  },
}
