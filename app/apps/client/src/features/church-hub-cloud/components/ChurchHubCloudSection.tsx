import { useTranslation } from 'react-i18next'

import {
  isServiceUnreachable,
  ServiceUnreachableText,
} from '~/features/backend-status'
import { CloudBackupPanel, useCloudBackupStatus } from '~/features/backup'
import { CloudSyncOff, CloudSyncOn, useCloudSyncSignIn } from '~/features/sync'
import { CloudAccountBar } from './CloudAccountBar'

/**
 * Church Hub Cloud: one Google sign-in for cloud sync (the songs and
 * programs on every computer and phone, and online) and free cloud
 * backups. Signed out, it offers that sign-in (or a guest church);
 * signed in, the account with its one sign-out, then cloud sync and
 * cloud backups, each turned on from here when it isn't yet.
 */
export function ChurchHubCloudSection() {
  const { t } = useTranslation('settings')
  const { status, isLoading, signIn, waitingFor, error } = useCloudSyncSignIn()
  const backup = useCloudBackupStatus()

  if (isLoading || !status || backup.isLoading) {
    return (
      <div
        className="h-[150px] rounded-xl bg-field"
        aria-busy="true"
        data-testid="church-hub-cloud-loading"
      />
    )
  }

  const cloud = status.cloud
  const backupSignedIn = backup.data?.signedIn ?? false
  // A build still on the legacy backend says cloud backups aren't there yet.
  const showBackups =
    cloud !== null || backupSignedIn || backup.data?.available === false
  const email = backup.data?.email ?? cloud?.ownerEmail ?? null
  const ownerEmail = status.ownerSession?.email ?? null

  return (
    <div className="space-y-4" data-testid="church-hub-cloud">
      {email && <CloudAccountBar email={email} />}
      {cloud ? (
        <CloudSyncOn
          cloud={cloud}
          ownerSession={status.ownerSession}
          signIn={signIn}
          waitingFor={waitingFor}
        />
      ) : (
        <CloudSyncOff
          signIn={signIn}
          waitingFor={waitingFor}
          ownerEmail={ownerEmail}
          signedIn={backupSignedIn}
        />
      )}
      {showBackups && <CloudBackupPanel />}
      {waitingFor && (
        <p className="text-xs text-fg-hint">
          {t('sections.cloudSync.signIn.waiting')}
        </p>
      )}
      {error &&
        (isServiceUnreachable(error) ? (
          <ServiceUnreachableText />
        ) : (
          <p className="text-xs text-fg" role="alert">
            {t('sections.cloudSync.signIn.failed')}
          </p>
        ))}
    </div>
  )
}
