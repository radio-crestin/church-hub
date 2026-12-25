import { readSettings } from './readSettings'
import type { ObsRequester } from '../obsRequester'

/** Settings that say which camera a source shows: a capture's device, an NDI source's name, a stream's address. */
const DEVICE_SETTINGS = [
  'device',
  'device_id',
  'video_device_id',
  'ndi_source_name',
  'input',
]

/** Which camera a source shows, as OBS names it; undefined when its settings don't say. */
export async function cameraDevice(
  obs: ObsRequester,
  name: string,
): Promise<string | undefined> {
  const settings = await readSettings(obs, name)
  return DEVICE_SETTINGS.map((key) => settings[key]).find(
    (value): value is string => typeof value === 'string' && value !== '',
  )
}
