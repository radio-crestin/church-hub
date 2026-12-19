import type { HearingProvider } from './types'

export const HEARING_SETTINGS_KEY = 'mixing_hearing'

export const OPENROUTER_URL = 'https://openrouter.ai/api/v1'

/** The only Codex model that takes audio in (`codex debug models`, Codex 0.179). */
export const CODEX_HEARING_MODEL = 'gpt-6.3-astra'

/** Each provider's model when none is chosen: one that takes audio in. Aliases to the newest Flash, as OpenRouter drops retired models (google/gemini-2.5-flash, 2026-12). */
export const DEFAULT_HEARING_MODELS: Record<HearingProvider, string> = {
  gemini: 'gemini-flash-latest',
  openrouter: '~google/gemini-flash-latest',
  openai: CODEX_HEARING_MODEL,
}

/** The longest clip sent to be heard (s). */
export const MAX_HEAR_SECONDS = 30
