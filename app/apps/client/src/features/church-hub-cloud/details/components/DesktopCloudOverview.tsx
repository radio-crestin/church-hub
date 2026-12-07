import { useTranslation } from 'react-i18next'

import type { SyncStatus } from '~/features/sync'
import { usePermissions } from '~/provider/permissions-provider'
import { CloudOverview } from './CloudOverview'
import { useOwnerAccountChurches } from '../hooks/useOwnerAccountChurches'

/**
 * The details on the church computer: its Church Hub Cloud account, and,
 * while the owner is signed in here, the account's other churches, to the
 * owner only (this computer's own window, or the user with their email).
 */
export function DesktopCloudOverview({
  status,
  email,
}: {
  status: SyncStatus
  email: string | null
}) {
  const { t } = useTranslation('settings')
  const { userId, userEmail } = usePermissions()
  const ownerEmail = status.cloud?.ownerEmail
  const ownerSignedIn = Boolean(
    status.ownerSession && status.ownerSession.email === ownerEmail,
  )
  const isOwner =
    userId === 0 ||
    Boolean(userEmail && userEmail.toLowerCase() === ownerEmail?.toLowerCase())
  const churches = useOwnerAccountChurches(ownerSignedIn && isOwner)

  return (
    <CloudOverview
      title={t('sections.cloudDetails.title')}
      status={status}
      accountEmail={email}
      accountChurches={
        ownerSignedIn && isOwner ? churches.data?.churches : undefined
      }
      device={undefined}
    />
  )
}
