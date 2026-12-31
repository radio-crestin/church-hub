import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { UpdateToSyncButton } from '~/features/backend-status'
import { SettingsSection } from '~/features/settings'
import type { SyncStatus } from '~/features/sync'
import { isTooOldToSync } from '~/features/sync/utils/isTooOldToSync'
import { ChurchRows, type CloudChurchFacts } from './ChurchRows'
import { CloudRoleText } from './CloudRoleText'
import { DetailRow } from './DetailRow'
import { OutlineLink } from './OutlineLink'
import { SyncNowButton } from './SyncNowButton'
import { SyncStateRows } from './SyncStateRows'
import type { CloudRole } from '../utils/cloudRoleOf'

interface CloudDetailsSectionProps {
  title: string
  /** The signed-in account (Google or Apple); null: none. */
  accountEmail: string | null
  church: CloudChurchFacts | null
  role: CloudRole | null
  /** The church's sync here, when this user may see it. */
  syncStatus: SyncStatus | null
  canSyncNow: boolean
  /** The web app's sign-in, where the account's churches are managed. */
  manageUrl: string
  /** The account's own sign-in or sign-out, where this page has one. */
  accountAction?: ReactNode
}

/**
 * What Church Hub Cloud knows here, each fact only when it applies: the
 * account, the church and its page, this app's role, and the
 * church's sync; then Sync now (the update, while this version is too old
 * for it) and the way to the web app.
 */
export function CloudDetailsSection({
  title,
  accountEmail,
  church,
  role,
  syncStatus,
  canSyncNow,
  manageUrl,
  accountAction,
}: CloudDetailsSectionProps) {
  const { t } = useTranslation('settings')
  const key = 'sections.cloudDetails'

  return (
    <SettingsSection title={title} testId="cloud-details">
      <dl className="divide-y divide-line">
        <DetailRow label={t(`${key}.account`)} testId="cloud-details-account">
          {accountEmail ?? (
            <span className="text-fg-hint">{t(`${key}.notSignedIn`)}</span>
          )}
        </DetailRow>
        {church && <ChurchRows church={church} />}
        {role && (
          <DetailRow label={t(`${key}.roleLabel`)} testId="cloud-details-role">
            <CloudRoleText role={role} />
          </DetailRow>
        )}
        {syncStatus && <SyncStateRows status={syncStatus} />}
      </dl>
      <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
        {canSyncNow &&
          (isTooOldToSync(syncStatus) ? (
            <UpdateToSyncButton />
          ) : (
            <SyncNowButton />
          ))}
        <OutlineLink href={manageUrl} testId="cloud-details-manage">
          {t(`${key}.manageOnWeb`)}
        </OutlineLink>
        {accountAction}
      </div>
    </SettingsSection>
  )
}
