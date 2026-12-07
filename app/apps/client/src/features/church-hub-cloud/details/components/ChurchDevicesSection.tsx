import { useTranslation } from 'react-i18next'

import { CloudDeviceList, useCloudDevices } from '~/features/cloud-devices'
import { SettingsSection } from '~/features/settings'

/**
 * The church's devices in use, the church computer first, when each was
 * last seen, and Revoke for the others (whoever may manage users).
 */
export function ChurchDevicesSection({
  thisDeviceId,
}: {
  thisDeviceId: string | null
}) {
  const { t } = useTranslation('settings')
  const { devices, revoke } = useCloudDevices(true)
  if (devices.isError) return null
  if (devices.isLoading) {
    return <div className="h-32 rounded-xl bg-field" aria-busy="true" />
  }
  return (
    <SettingsSection
      title={t('sections.cloudDevices.devices')}
      testId="cloud-details-devices"
    >
      <CloudDeviceList
        devices={devices}
        revoke={revoke}
        allActive
        thisDeviceId={thisDeviceId}
        showHeading={false}
      />
    </SettingsSection>
  )
}
