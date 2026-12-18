import { getSetting } from '../../../settings'

/** This PC's Host FX setting (app_settings, never synced). */
export const HOSTFX_SETTINGS_KEY = 'mixing_hostfx'

/** The sound card the engine plays through, and how. */
export interface HostFxInterface {
  /** An audio device's id (osc_list_audio_devices); '' = automatic: the console's USB interface. */
  deviceId: string
  /** Hz; null: the device's own rate. */
  sampleRate: number | null
  /** Samples per buffer; null: the engine's default (64). */
  bufferFrames: number | null
}

export interface HostFxSettings {
  /** Installed VST3/CLAP plug-ins may be scanned and run: third-party code, off until an administrator allows it. */
  pluginsAllowed: boolean
  /** Folders an administrator added to search for plug-ins, besides the standard ones and Church Hub's own. */
  pluginFolders: string[]
  interface: HostFxInterface
}

export const AUTOMATIC_INTERFACE: HostFxInterface = {
  deviceId: '',
  sampleRate: null,
  bufferFrames: null,
}

export function readHostFxSettings(): HostFxSettings {
  const value = getSetting('app_settings', HOSTFX_SETTINGS_KEY)?.value
  const saved = value ? (JSON.parse(value) as Partial<HostFxSettings>) : {}
  return {
    pluginsAllowed: saved.pluginsAllowed === true,
    pluginFolders: Array.isArray(saved.pluginFolders)
      ? saved.pluginFolders.filter((f) => typeof f === 'string')
      : [],
    interface: { ...AUTOMATIC_INTERFACE, ...saved.interface },
  }
}
