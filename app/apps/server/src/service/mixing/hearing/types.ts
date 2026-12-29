/**
 * Who hears `audio_hear`'s clips: Codex with the ChatGPT account signed in there, unless an administrator chose a
 * service with a key: Gemini or OpenAI (Live translation's keys), or an audio model through OpenRouter.
 */
export type HearingProvider = 'codex' | KeyedHearingProvider
export type KeyedHearingProvider = 'gemini' | 'openrouter' | 'openai'

/** This computer's hearing setting (app_settings `mixing_hearing`, never synced): on, through Codex, unless someone changed it. */
export interface HearingSettings {
  allowed: boolean
  provider: HearingProvider
  /** The provider's model; its default when empty. */
  model: string
  /** OpenRouter's key (sealed at rest); '' when none is saved. */
  openrouterApiKey: string
  /** OpenRouter's address, or another OpenAI-compatible one; the key is sent only there. */
  openrouterBaseUrl: string
}

export type KeyedHearingSettings = HearingSettings & {
  provider: KeyedHearingProvider
}
