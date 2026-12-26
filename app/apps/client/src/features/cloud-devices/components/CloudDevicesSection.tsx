import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useToast } from '~/ui/toast'
import { AddCloudDevice } from './AddCloudDevice'
import { CloudDeviceList } from './CloudDeviceList'
import { useCloudDevices, useConnectCloud } from '../hooks/useCloudDevices'
import { useCloudForLinks } from '../hooks/useCloudForLinks'

/**
 * Settings > Phones > Join with a link (T-168): a phone or browser opens the
 * link on the public app and is bound to this church on the cloud sync
 * service, with the chosen account's permissions.
 */
export function CloudDevicesSection() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const cloud = useCloudForLinks()
  const { devices, add, revoke } = useCloudDevices(cloud.isConnected)
  const connect = useConnectCloud()

  if (cloud.isLoading) return null

  if (!cloud.isConnected && !cloud.connectsWithLink) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-fg-body">
          {t(
            cloud.canConnect
              ? 'sections.cloudDevices.notConnected'
              : 'sections.cloudDevices.connectThere',
          )}
        </p>
        {cloud.canConnect && (
          <Button
            onClick={() =>
              connect.mutate(undefined, {
                onError: (error) =>
                  showToast(
                    t('sections.cloudDevices.connectFailed', {
                      error: error.message,
                    }),
                    'error',
                  ),
              })
            }
            disabled={connect.isPending}
            data-testid="cloud-connect"
          >
            {connect.isPending
              ? t('sections.cloudDevices.connecting')
              : t('sections.cloudDevices.connect')}
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <AddCloudDevice add={add} cloud={cloud} />
      {cloud.isConnected && (
        <CloudDeviceList devices={devices} revoke={revoke} />
      )}
    </div>
  )
}
