import { liveTranslationKeys } from './liveTranslationKeys'
import type { HearingSettings } from './types'

/** The setting as the app and agents see it: which keys are there, never a key. */
export function publicHearingSettings(settings: HearingSettings) {
  const { openrouterApiKey, ...shown } = settings
  const keys = liveTranslationKeys()
  return {
    ...shown,
    keys: {
      gemini: keys.gemini !== '',
      openai: keys.openai !== '',
      openrouter: openrouterApiKey !== '',
    },
  }
}
