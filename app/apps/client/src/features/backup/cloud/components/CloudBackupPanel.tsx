import { CloudBackupList } from './CloudBackupList'
import { CloudBackupNow } from './CloudBackupNow'
import { CloudBackupOff } from './CloudBackupOff'
import { CloudBackupSchedule } from './CloudBackupSchedule'
import { CloudBackupStorage } from './CloudBackupStorage'
import { CloudBackupUnavailable } from './CloudBackupUnavailable'
import { useCloudBackupStatus, useCloudBackups } from '../hooks'

/**
 * Cloud backups (free), the backup half of a Church Hub Cloud account:
 * back up now or on a schedule, restore or delete a backup, or turn them on
 * when the account's sign-in didn't bring them along.
 */
export function CloudBackupPanel() {
  const { data: status, isLoading } = useCloudBackupStatus()
  const signedIn = status?.signedIn ?? false
  const backups = useCloudBackups(signedIn)

  return (
    <div className="space-y-4" data-testid="cloud-backup-panel">
      {isLoading || !status ? (
        <div className="h-[74px] rounded-xl bg-field" aria-busy="true" />
      ) : !status.available ? (
        <CloudBackupUnavailable />
      ) : !signedIn ? (
        <CloudBackupOff />
      ) : (
        <>
          <CloudBackupStorage usage={backups.data?.usage} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <CloudBackupNow lastBackupAt={status.lastBackupAt} />
            <CloudBackupSchedule status={status} />
          </div>
          <CloudBackupList
            backups={backups.data?.backups}
            isLoading={backups.isLoading}
            error={backups.error}
          />
        </>
      )}
    </div>
  )
}
