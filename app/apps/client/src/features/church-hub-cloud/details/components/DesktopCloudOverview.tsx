import { useTranslation } from 'react-i18next'

import type { SyncStatus } from '~/features/sync'
import { usePermissions } from '~/provider/permissions-provider'
import { CloudOverview } from './CloudOverview'
import { useOwnerAccountChurches } from '../hooks/useOwnerAccountChurches'

/**
 * The details on the church computer: its Church Hub Cloud account, and,
 * while the owner is signed in here, the account's other churches, to the
 * owner only (the server answers them to whoever signed in as the owner).
 */
export function DesktopCloudOverview({
  status,
  email,
}: {
  status: SyncStatus
  email: string | null
}) {
  const { t } = useTranslation('settings')
  const { userId } = usePermissions()
  const ownerSignedIn = Boolean(
    status.ownerSession &&
      status.ownerSession.email === status.cloud?.ownerEmail,
  )
  const churches = useOwnerAccountChurches(ownerSignedIn, userId)

  return (
    <CloudOverview
      title={t('sections.cloudDetails.title')}
      status={status}
      accountEmail={email}
      accountChurches={ownerSignedIn ? churches.data?.churches : undefined}
      device={undefined}
    />
  )
}
