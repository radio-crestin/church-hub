import { getSetting } from '../../../settings'

/** This PC's Host FX setting (app_settings, never synced). */
export const HOSTFX_SETTINGS_KEY = 'mixing_hostfx'

export interface HostFxSettings {
  /** Installed VST3/CLAP plug-ins may be scanned and run: third-party code, off until an administrator allows it. */
  pluginsAllowed: boolean
}

export function readHostFxSettings(): HostFxSettings {
  const value = getSetting('app_settings', HOSTFX_SETTINGS_KEY)?.value
  const saved = value ? (JSON.parse(value) as Partial<HostFxSettings>) : {}
  return { pluginsAllowed: saved.pluginsAllowed === true }
}
