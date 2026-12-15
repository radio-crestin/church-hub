/** A preference this device keeps for itself, whoever the church is. */
type DevicePreferenceName = 'language' | 'theme'

const keyFor = (name: DevicePreferenceName) => `church-hub-${name}-preference`

export function readDevicePreference(
  name: DevicePreferenceName,
): string | null {
  return localStorage.getItem(keyFor(name))
}

export function saveDevicePreference(
  name: DevicePreferenceName,
  value: string,
): void {
  localStorage.setItem(keyFor(name), value)
}
