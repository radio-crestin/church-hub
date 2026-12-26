import {
  DEFAULT_HEARING_MODELS,
  HEARING_SETTINGS_KEY,
  OPENROUTER_URL,
} from './hearingDefaults'
import type { HearingProvider, HearingSettings } from './types'
import { getSetting } from '../../settings'

const PROVIDERS: readonly HearingProvider[] = [
  'codex',
  'gemini',
  'openrouter',
  'openai',
]

/** The hearing setting, its secret opened (the server's own read): on and through Codex, which needs no key, until someone chooses. */
export function readHearingSettings(): HearingSettings {
  const value = getSetting('app_settings', HEARING_SETTINGS_KEY)?.value
  const saved = value ? (JSON.parse(value) as Partial<HearingSettings>) : {}
  const provider =
    saved.provider && PROVIDERS.includes(saved.provider)
      ? saved.provider
      : 'codex'
  return {
    allowed: (saved.allowed ?? true) === true,
    provider,
    model: saved.model?.trim() || DEFAULT_HEARING_MODELS[provider],
    openrouterApiKey: saved.openrouterApiKey ?? '',
    openrouterBaseUrl: saved.openrouterBaseUrl?.trim() || OPENROUTER_URL,
  }
}
