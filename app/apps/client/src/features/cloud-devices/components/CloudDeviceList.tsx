import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useUsers } from '~/features/users'
import { ConfirmModal } from '~/ui/modal'
import { createLogger } from '~/utils/logger'
import { CloudDeviceMeta } from './CloudDeviceMeta'
import { CloudDeviceRevokeFailure } from './CloudDeviceRevokeFailure'
import { CloudDeviceState } from './CloudDeviceState'
import type { useCloudDevices } from '../hooks/useCloudDevices'
import type { CloudDevice } from '../service/cloudDevicesApi'

type CloudDevicesState = ReturnType<typeof useCloudDevices>

const logger = createLogger('app:cloud-devices')

interface CloudDeviceListProps {
  devices: CloudDevicesState['devices']
  revoke: CloudDevicesState['revoke']
  /**
   * Every device still in use, the church's computer first (never revoked
   * from here); else those that joined with a link, revoked ones too.
   */
  allActive?: boolean
  /** The device this page runs on: marked, and not revoked from itself. */
  thisDeviceId?: string | null
  /** Its own "Devices" heading; off where its section has that title. */
  showHeading?: boolean
}

/** The church's devices (those that joined with a link); revoking one ends its access. */
export function CloudDeviceList({
  devices,
  revoke,
  allActive = false,
  thisDeviceId = null,
  showHeading = true,
}: CloudDeviceListProps) {
  const { t } = useTranslation('settings')
  const { data: users = [] } = useUsers()
  const [toRevoke, setToRevoke] = useState<CloudDevice | null>(null)
  // A Church Hub admin's device past its expiry no longer opens anything.
  const live = (devices.data ?? []).filter(
    (device) => !device.expiresAt || device.expiresAt * 1000 > Date.now(),
  )
  const joined = allActive
    ? live
        .filter((device) => !device.revokedAt)
        .sort((a, b) => Number(b.isServer) - Number(a.isServer))
    : live.filter((device) => !device.isServer)

  const closeRevoke = () => {
    setToRevoke(null)
    revoke.reset()
  }

  const confirmRevoke = () => {
    if (!toRevoke) return
    revoke.mutate(toRevoke.id, {
      onSuccess: closeRevoke,
      onError: (error) =>
        logger.error(`Could not revoke ${toRevoke.name}: ${error.message}`),
    })
  }

  return (
    <div className="flex flex-col gap-2">
      {showHeading && (
        <h3 className="text-sm font-medium text-fg">
          {t('sections.cloudDevices.devices')}
        </h3>
      )}
      {joined.length === 0 ? (
        <p className="text-sm text-fg-label">
          {t('sections.cloudDevices.none')}
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {joined.map((device) => (
            <li
              key={device.id}
              data-testid="cloud-device"
              className="flex min-h-12 items-center justify-between gap-3 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-fg">
                  {device.name}
                </p>
                <CloudDeviceMeta
                  device={device}
                  userName={
                    users.find((user) => user.id === device.userId)?.name ??
                    null
                  }
                />
              </div>
              <CloudDeviceState
                device={device}
                isThisDevice={device.id === thisDeviceId}
                onRevoke={() => setToRevoke(device)}
              />
            </li>
          ))}
        </ul>
      )}
      <ConfirmModal
        isOpen={toRevoke !== null}
        title={t('sections.cloudDevices.revokeConfirm.title')}
        message={t('sections.cloudDevices.revokeConfirm.message', {
          name: toRevoke?.name ?? '',
        })}
        confirmLabel={t('sections.cloudDevices.revoke')}
        variant="danger"
        isLoading={revoke.isPending}
        onConfirm={confirmRevoke}
        onCancel={closeRevoke}
        testId="cloud-device-revoke-confirm"
      >
        {revoke.error && <CloudDeviceRevokeFailure error={revoke.error} />}
      </ConfirmModal>
    </div>
  )
}
