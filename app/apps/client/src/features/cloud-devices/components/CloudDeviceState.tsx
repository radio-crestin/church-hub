import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { CloudDevice } from '../service/cloudDevicesApi'

/**
 * A device row's end: revoked, this device (never revoked from itself),
 * the church's computer (kept), or the way to revoke it.
 */
export function CloudDeviceState({
  device,
  isThisDevice,
  onRevoke,
}: {
  device: CloudDevice
  isThisDevice: boolean
  onRevoke: () => void
}) {
  const { t } = useTranslation('settings')
  const note = device.revokedAt
    ? t('sections.cloudDevices.revoked')
    : isThisDevice
      ? t('sections.cloudDevices.thisDevice')
      : null
  if (note) {
    return <span className="shrink-0 text-xs text-fg-hint">{note}</span>
  }
  if (device.isServer) return null
  return (
    <Button
      variant="outline"
      size="sm"
      className="shrink-0 max-md:min-h-11"
      onClick={onRevoke}
      aria-label={`${t('sections.cloudDevices.revoke')} ${device.name}`}
      data-testid="cloud-device-revoke"
    >
      {t('sections.cloudDevices.revoke')}
    </Button>
  )
}
