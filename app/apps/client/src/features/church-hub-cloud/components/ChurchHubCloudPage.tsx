import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CloudBackupPanel, useCloudBackupStatus } from '~/features/backup'
import { SettingsSection } from '~/features/settings'
import {
  CloudGuestOption,
  CloudRecoverCard,
  CloudSyncOff,
  CloudSyncOn,
  useCloudSyncSignIn,
} from '~/features/sync'
import { CloudAccountBar } from './CloudAccountBar'
import { CloudBenefits } from './CloudBenefits'
import { DataLocationPicker } from './DataLocationPicker'
import { KeepLocalConfirm } from './KeepLocalConfirm'
import { NotStoredInCloudNotice } from './NotStoredInCloudNotice'
import { cloudSetupOf } from '../cloudSetup'

/**
 * Settings › Church Hub Cloud: where the church's data lives (this computer
 * only, or Church Hub Cloud with one Google sign-in), what the cloud gives
 * and what it never keeps. Once in the cloud: the account, cloud sync and
 * cloud backups, each finished from here when the setup is half done.
 */
export function ChurchHubCloudPage() {
  const { t } = useTranslation('settings')
  const { status, isLoading, signIn, waitingFor, error } = useCloudSyncSignIn()
  const backup = useCloudBackupStatus()
  const [confirmingLocal, setConfirmingLocal] = useState(false)

  if (isLoading || !status || backup.isLoading) {
    return (
      <div
        className="h-[320px] rounded-xl bg-field"
        aria-busy="true"
        data-testid="church-hub-cloud-loading"
      />
    )
  }

  const cloud = status.cloud
  const backupsAvailable = backup.data?.available !== false
  const setup = cloudSetupOf({
    cloud,
    backupSignedIn: backup.data?.signedIn ?? false,
    backupsAvailable,
  })
  const isLocal = setup === 'local'
  const email = backup.data?.email ?? cloud?.ownerEmail ?? null
  const ownerEmail = status.ownerSession?.email ?? null
  const busy = waitingFor !== null || confirmingLocal

  return (
    <div className="flex flex-col gap-6" data-testid="church-hub-cloud">
      <SettingsSection
        title={t('sections.churchHubCloud.title')}
        description={t('sections.churchHubCloud.description')}
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <DataLocationPicker
              setup={setup}
              email={email}
              signingIn={waitingFor === 'connect'}
              disabled={busy}
              onChooseCloud={() => signIn('connect')}
              onChooseLocal={() => setConfirmingLocal(true)}
            />
            {waitingFor && (
              <p className="text-xs text-fg-hint" role="status">
                {t('sections.cloudSync.signIn.waiting')}
              </p>
            )}
            {error && (
              <p className="text-xs text-live" role="alert">
                {t('sections.cloudSync.signIn.failed')}
              </p>
            )}
          </div>
          <CloudBenefits />
          <NotStoredInCloudNotice />
          {isLocal && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <CloudRecoverCard
                signIn={signIn}
                waitingFor={waitingFor}
                ownerEmail={ownerEmail}
              />
              <CloudGuestOption disabled={busy} />
            </div>
          )}
        </div>
      </SettingsSection>

      {!isLocal && (
        <SettingsSection title={t('sections.churchHubCloud.syncTitle')}>
          <div className="space-y-4">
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
              />
            )}
          </div>
        </SettingsSection>
      )}

      {(!isLocal || !backupsAvailable) && (
        <SettingsSection title={t('sections.churchHubCloud.backupsTitle')}>
          <CloudBackupPanel />
        </SettingsSection>
      )}

      <KeepLocalConfirm
        isOpen={confirmingLocal}
        isGuest={setup === 'guest'}
        onClose={() => setConfirmingLocal(false)}
      />
    </div>
  )
}
