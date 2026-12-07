import { CloudDeviceList, useCloudDevices } from '~/features/cloud-devices'
import { SettingsSection } from '~/features/settings'

/**
 * The church's devices, the church computer first among them by age, when
 * each was last seen, and Revoke for the others (whoever may manage users).
 */
export function ChurchDevicesSection({
  thisDeviceId,
}: {
  thisDeviceId: string | null
}) {
  const { devices, revoke } = useCloudDevices(true)
  if (devices.isError) return null
  if (devices.isLoading) {
    return <div className="h-32 rounded-xl bg-field" aria-busy="true" />
  }
  return (
    <SettingsSection testId="cloud-details-devices">
      <CloudDeviceList
        devices={devices}
        revoke={revoke}
        withServer
        thisDeviceId={thisDeviceId}
      />
    </SettingsSection>
  )
}
