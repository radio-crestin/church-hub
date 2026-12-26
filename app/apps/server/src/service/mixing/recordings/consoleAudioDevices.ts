import { getSetting, upsertSetting } from '../../settings'

/** The sound card each console records from and plays through, by console id (app_settings: one PC's cards). */
const KEY = 'mixing_audio_devices'

export interface ConsoleAudioDevice {
  /** The audio process's device id (osc_list_audio_devices). */
  id: string
  name: string
  /** How many inputs to record; all the card has when left out. */
  channels?: number
  sampleRate?: number
}

/** Every console's saved sound card, by console id. */
export function readConsoleAudioDevices(): Record<string, ConsoleAudioDevice> {
  const value = getSetting('app_settings', KEY)?.value
  return value ? (JSON.parse(value) as Record<string, ConsoleAudioDevice>) : {}
}

/** The sound card saved for a console, if any. */
export function getConsoleAudioDevice(
  consoleId: string,
): ConsoleAudioDevice | null {
  return readConsoleAudioDevices()[consoleId] ?? null
}

/** Saves the sound card a console records from and plays through; null: none, so its USB interface is found again. */
export function upsertConsoleAudioDevice(
  consoleId: string,
  device: ConsoleAudioDevice | null,
): void {
  const { [consoleId]: _, ...others } = readConsoleAudioDevices()
  const result = upsertSetting('app_settings', {
    key: KEY,
    value: JSON.stringify(device ? { ...others, [consoleId]: device } : others),
  })
  if (!result.success) {
    throw new Error(`Saving the sound card failed: ${result.error}`)
  }
}
