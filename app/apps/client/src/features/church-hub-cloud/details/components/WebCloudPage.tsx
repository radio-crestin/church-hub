import { useTranslation } from 'react-i18next'

import { pageChurch } from '~/features/public-app/service/pageChurch'
import { useSyncStatus } from '~/features/sync'
import { usePermissions } from '~/provider/permissions-provider'
import { CloudOverview } from './CloudOverview'
import { WebAccountAction } from './WebAccountAction'
import { useThisCloudDevice } from '../hooks/useThisCloudDevice'
import { useWebAccount } from '../hooks/useWebAccount'

/**
 * Settings › Church Hub Cloud on the web app: the church this browser
 * opens on Church Hub Cloud, the account signed in at /login, and their
 * details. Setting the cloud up is the church computer's.
 */
export function WebCloudPage() {
  const { t } = useTranslation('settings')
  const { hasPermission } = usePermissions()
  const status = useSyncStatus(hasPermission('settings.view'))
  const account = useWebAccount(true)
  const device = useThisCloudDevice(true)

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
    </div>
  )
}
