import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  isServiceUnreachable,
  ServiceUnreachableText,
} from '~/features/backend-status'
import { CloudBackupPanel, useCloudBackupStatus } from '~/features/backup'
import { ChurchProfileCard } from '~/features/church-profile'
import { NotSavedInCloudNote } from '~/features/secret-store'
import { SettingsSection } from '~/features/settings'
import {
  CloudGuestOption,
  CloudRecoverCard,
  OwnerSignInButtons,
  ownerSessionElsewhere,
  syncStatusQueryKey,
  useCloudSyncSignIn,
  useOwnerProviderChoice,
  yourOwnerSession,
} from '~/features/sync'
import { CloudBenefits } from './CloudBenefits'
import { CloudSyncSection } from './CloudSyncSection'
import { DataLocationPicker } from './DataLocationPicker'
import { KeepLocalConfirm } from './KeepLocalConfirm'
import { cloudSetupOf } from '../cloudSetup'
import { DesktopCloudOverview } from '../details/components/DesktopCloudOverview'

/**
 * Settings › Church Hub Cloud: where the church's data lives (this computer
 * only, or Church Hub Cloud with one sign-in, with Google or Apple), what
 * the cloud gives and what it never keeps. Choosing the cloud goes
 * straight to the only provider, else shows their buttons under the choice. Once in the cloud: its details (DesktopCloudOverview),
 * the account, cloud sync and
 * cloud backups, the half not set up yet first, with what finishes it, and
 * the benefits after them.
 */
export function ChurchHubCloudPage() {
  const { t } = useTranslation('settings')
  const { status, isLoading, signIn, waitingFor, error } = useCloudSyncSignIn()
  const cloudChoice = useOwnerProviderChoice()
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

  const backupsAvailable = backup.data?.available !== false
  const setup = cloudSetupOf({
    cloud: status.cloud,
    backupSignedIn: backup.data?.signedIn ?? false,
    backupsAvailable,
  })
  const isLocal = setup === 'local'
  const email = backup.data?.email ?? status.cloud?.ownerEmail ?? null
  const busy = waitingFor !== null || confirmingLocal
  const about = (
    <div className="space-y-5">
      <CloudBenefits />
      <NotSavedInCloudNote />
    </div>
  )
  const syncSection = (
    <CloudSyncSection
      key="sync"
      status={status}
      email={email}
      signIn={signIn}
      waitingFor={waitingFor}
    />
  )
  const backupsSection = (
    <SettingsSection
      key="backups"
      title={t('sections.churchHubCloud.backupsTitle')}
    >
      <CloudBackupPanel />
    </SettingsSection>
  )
  // The half still to set up comes first; on this computer only, a backend
  // without cloud backups still says so.
  let sections = [syncSection, backupsSection]
  if (setup === 'syncOnly') sections = [backupsSection, syncSection]
  if (isLocal) sections = backupsAvailable ? [] : [backupsSection]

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
              onChooseCloud={() =>
                cloudChoice.start((provider) => signIn('connect', { provider }))
              }
              onChooseLocal={() => setConfirmingLocal(true)}
            />
            {cloudChoice.choosing && (
              <OwnerSignInButtons
                onSignIn={cloudChoice.choose}
                waiting={false}
                testId="data-location-sign-in"
              />
            )}
            {waitingFor && (
              <p className="text-xs text-fg-hint" role="status">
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
          {isLocal && about}
          {isLocal && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <CloudRecoverCard
                signIn={signIn}
                waitingFor={waitingFor}
                ownerEmail={yourOwnerSession(status)?.email ?? null}
                elsewhere={ownerSessionElsewhere(status)}
              />
              <CloudGuestOption disabled={busy} />
            </div>
          )}
        </div>
      </SettingsSection>

      {status.cloud && <DesktopCloudOverview status={status} email={email} />}

      {status.cloud?.ownerEmail && (
        <ChurchProfileCard
          profile={status.cloud.profile}
          ownerSignedIn={
            yourOwnerSession(status)?.email === status.cloud.ownerEmail
          }
          signIn={(provider, profile) =>
            signIn('manage', { provider, profile })
          }
          signingIn={waitingFor === 'manage'}
          statusQueryKey={syncStatusQueryKey}
        />
      )}

      {sections}

      {!isLocal && <SettingsSection>{about}</SettingsSection>}

      <KeepLocalConfirm
        isOpen={confirmingLocal}
        isGuest={setup === 'guest'}
        onClose={() => setConfirmingLocal(false)}
      />
    </div>
  )
}
