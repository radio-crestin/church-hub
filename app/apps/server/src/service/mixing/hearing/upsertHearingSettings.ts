import { HEARING_SETTINGS_KEY } from './hearingDefaults'
import { readHearingSettings } from './readHearingSettings'
import type { HearingSettings } from './types'
import { upsertSetting } from '../../settings'
import { emitMixingEvent } from '../mixingEvents'

/**
 * Saves a change to the hearing setting. Another provider starts on its own default model unless one is given; another
 * OpenRouter address drops the saved key unless a new one comes with it, so a key is never sent where it wasn't given for.
 */
export function upsertHearingSettings(
  change: Partial<HearingSettings>,
): HearingSettings {
  const before = readHearingSettings()
  const next = { ...before, ...change }
  if (
    change.provider &&
    change.provider !== before.provider &&
    change.model === undefined
  ) {
    next.model = ''
  }
  if (
    change.openrouterBaseUrl !== undefined &&
    change.openrouterBaseUrl !== before.openrouterBaseUrl &&
    change.openrouterApiKey === undefined
  ) {
    next.openrouterApiKey = ''
  }
  const result = upsertSetting('app_settings', {
    key: HEARING_SETTINGS_KEY,
    value: JSON.stringify(next),
  })
  if (!result.success) {
    throw new Error(`Saving the hearing setting failed: ${result.error}`)
  }
  emitMixingEvent({ type: 'analysis' })
  return readHearingSettings()
}
