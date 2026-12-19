import {
  DEFAULT_HEARING_MODELS,
  HEARING_SETTINGS_KEY,
  OPENROUTER_URL,
} from './hearingDefaults'
import type { HearingProvider, HearingSettings } from './types'
import { getSetting } from '../../settings'

const PROVIDERS: readonly HearingProvider[] = ['gemini', 'openrouter', 'openai']

/** The hearing setting, its secret opened (the server's own read): off and on Gemini until someone chooses. */
export function readHearingSettings(): HearingSettings {
  const value = getSetting('app_settings', HEARING_SETTINGS_KEY)?.value
  const saved = value ? (JSON.parse(value) as Partial<HearingSettings>) : {}
  const provider =
    saved.provider && PROVIDERS.includes(saved.provider)
      ? saved.provider
      : 'gemini'
  return {
    allowed: saved.allowed === true,
    provider,
    model: saved.model?.trim() || DEFAULT_HEARING_MODELS[provider],
    codex: saved.codex !== false,
    openrouterApiKey: saved.openrouterApiKey ?? '',
    openrouterBaseUrl: saved.openrouterBaseUrl?.trim() || OPENROUTER_URL,
  }
}
