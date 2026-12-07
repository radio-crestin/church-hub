import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings'
import {
  CloudSyncOff,
  CloudSyncOn,
  type OwnerSignInIntent,
  type SyncStatus,
  yourOwnerSession,
} from '~/features/sync'
import { CloudAccountBar } from './CloudAccountBar'

interface CloudSyncSectionProps {
  status: SyncStatus
  /** The Google account this PC is signed in to Church Hub Cloud with. */
  email: string | null
  signIn: (intent: OwnerSignInIntent) => void
  waitingFor: OwnerSignInIntent | null
}

/**
 * In the cloud: the account with its sign-out, then cloud sync (who owns
 * the church, the owner's tools), or turning it on when only backups are.
 */
export function CloudSyncSection({
  status,
  email,
  signIn,
  waitingFor,
}: CloudSyncSectionProps) {
  const { t } = useTranslation('settings')

  return (
    <SettingsSection title={t('sections.churchHubCloud.syncTitle')}>
      <div className="space-y-4">
        {email && <CloudAccountBar email={email} />}
        {status.cloud ? (
          <CloudSyncOn
            cloud={status.cloud}
            ownerSession={status.ownerSession}
            signIn={signIn}
            waitingFor={waitingFor}
          />
        ) : (
          <CloudSyncOff
            signIn={signIn}
            waitingFor={waitingFor}
            ownerEmail={yourOwnerSession(status)?.email ?? null}
          />
        )}
      </div>
    </SettingsSection>
  )
}
