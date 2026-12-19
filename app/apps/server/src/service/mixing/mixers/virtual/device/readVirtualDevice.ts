import type { VirtualDeviceSettings } from './types'
import { getSetting } from '../../../../settings'

/** Where the broadcast mix's device settings live (app_settings, never synced: a console id is one PC's). */
export const VIRTUAL_DEVICE_KEY = 'mixing_virtual_device'

/** The broadcast mix's device settings; null until device_add_software_mixer lists it. */
export function readVirtualDevice(): VirtualDeviceSettings | null {
  const value = getSetting('app_settings', VIRTUAL_DEVICE_KEY)?.value
  return value ? (JSON.parse(value) as VirtualDeviceSettings) : null
}
