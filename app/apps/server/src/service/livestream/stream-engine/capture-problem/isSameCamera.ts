/**
 * Whether OBS's setting for a camera (`obsDevice`) is the device FFmpeg
 * lists as `id`. On Windows OBS keeps `name:path`, `#` and `:` in each
 * written `#22` and `#3A`, and FFmpeg `@device_pnp_` and the path; macOS and
 * Linux give both the same id (FFmpeg's with `uid:` on macOS).
 */
export function isSameCamera(id: string, obsDevice: string): boolean {
  const device = id.replace(/^(@device_pnp_|uid:)/, '').toLowerCase()
  const path = obsDevice
    .slice(obsDevice.indexOf(':') + 1)
    .replaceAll('#3A', ':')
    .replaceAll('#22', '#')
  return [obsDevice, path].some((value) => value.toLowerCase() === device)
}
