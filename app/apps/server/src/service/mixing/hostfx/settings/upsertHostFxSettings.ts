import {
  HOSTFX_SETTINGS_KEY,
  type HostFxSettings,
  readHostFxSettings,
} from './readHostFxSettings'
import { upsertSetting } from '../../../settings'
import { emitMixingEvent } from '../../mixingEvents'

export function upsertHostFxSettings(
  change: Partial<HostFxSettings>,
): HostFxSettings {
  const next = { ...readHostFxSettings(), ...change }
  const result = upsertSetting('app_settings', {
    key: HOSTFX_SETTINGS_KEY,
    value: JSON.stringify(next),
  })
  if (!result.success) {
    throw new Error(`Saving the Host FX setting failed: ${result.error}`)
  }
  emitMixingEvent({ type: 'hostfx' })
  return next
}
