import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DeletionFailedNotice } from '~/features/public-app/components/DeletionFailedNotice'
import { LeaveChurchSection } from '~/features/public-app/components/LeaveChurchSection'
import { takeDeletionFailure } from '~/features/public-app/service/accountDeletion'
import { pageChurch } from '~/features/public-app/service/pageChurch'
import { useSyncStatus } from '~/features/sync'
import { usePermissions } from '~/provider/permissions-provider'
import { CloudOverview } from './CloudOverview'
import { DeleteAccountSection } from './DeleteAccountSection'
import { WebAccountAction } from './WebAccountAction'
import { useThisCloudDevice } from '../hooks/useThisCloudDevice'
import { useWebAccount } from '../hooks/useWebAccount'

/**
 * Settings › Church Hub Cloud on the web app: the church this browser
 * opens on Church Hub Cloud, the account signed in from the church menu,
 * their details, leaving the church on this device, and deleting the
 * account (why the last attempt failed, when it came back here, signed in
 * or not). Setting the cloud up is the church computer's.
 */
export function WebCloudPage() {
  const { t } = useTranslation('settings')
  const { hasPermission } = usePermissions()
  const status = useSyncStatus(hasPermission('settings.view'))
  const account = useWebAccount(true)
  const device = useThisCloudDevice(true)
  const [deletionFailure] = useState(takeDeletionFailure)

  if (status.isLoading || account.isLoading || device.isLoading) {
    return (
      <div
        className="h-[320px] rounded-xl bg-field"
        aria-busy="true"
        data-testid="church-hub-cloud-loading"
      />
    )
  }

  return (
    <div className="flex flex-col gap-6" data-testid="church-hub-cloud-web">
      <CloudOverview
        title={t('sections.churchHubCloud.title')}
        status={status.data}
        accountEmail={account.data?.email ?? null}
        accountChurches={account.data?.churches}
        device={device.data}
        ownDeviceId={pageChurch()?.deviceId ?? null}
        accountAction={<WebAccountAction signedIn={Boolean(account.data)} />}
      />
      <LeaveChurchSection />
      {account.data ? (
        <DeleteAccountSection
          account={account.data}
          failure={deletionFailure}
        />
      ) : (
        deletionFailure && <DeletionFailedNotice failure={deletionFailure} />
      )}
    </div>
  )
}
