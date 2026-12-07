import { useTranslation } from 'react-i18next'

import { formatRelativeTime } from '~/features/sync/utils/formatRelativeTime'
import type { CloudDevice } from '../service/cloudDevicesApi'

/**
 * One line under a device's name: whose it is (or that it is the church's
 * computer), when it was last seen (else added), and when a Church Hub
 * admin's access ends.
 */
export function CloudDeviceMeta({
  device,
  userName,
}: {
  device: CloudDevice
  userName: string | null
}) {
  const { t, i18n } = useTranslation('settings')
  const date = (seconds: number) =>
    new Date(seconds * 1000).toLocaleDateString(i18n.language)
  const parts = [
    device.isServer ? t('sections.cloudDevices.churchComputer') : userName,
    device.lastSeenAt
      ? t('sections.cloudDevices.lastSeen', {
          when: formatRelativeTime(device.lastSeenAt * 1000, i18n.language),
        })
      : t('sections.cloudDevices.addedOn', { date: date(device.createdAt) }),
    device.expiresAt && !device.revokedAt
      ? t('sections.cloudDevices.adminUntil', {
          date: new Date(device.expiresAt * 1000).toLocaleString(
            i18n.language,
            { dateStyle: 'medium', timeStyle: 'short' },
          ),
        })
      : null,
  ]
  return (
    <p className="truncate text-xs text-fg-hint">
      {parts.filter(Boolean).join(' · ')}
    </p>
  )
}
