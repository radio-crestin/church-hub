/**
 * AVFoundation's option for a device by its id (parseAvfoundationDevices):
 * its unique id or its place in the list; it overrides the input name.
 */
export function avfoundationDevice(
  kind: 'video' | 'audio',
  id: string,
): string[] {
  return id.startsWith('uid:')
    ? [`-${kind}_device_id`, id]
    : [`-${kind}_device_index`, id.replace(/^index:/, '')]
}
