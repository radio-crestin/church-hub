import type { HearingProvider } from './types'

/** The provider as the chat and the agent name it. */
export const HEARING_PROVIDER_NAMES: Record<HearingProvider, string> = {
  codex: 'Codex',
  gemini: 'Gemini',
  openrouter: 'OpenRouter',
  openai: 'OpenAI',
}
