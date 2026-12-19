/** Where `audio_hear` sends a clip to be heard: Gemini with the Live translation key, Gemini (or another audio model) through OpenRouter, or OpenAI with the Live translation key. */
export type HearingProvider = 'gemini' | 'openrouter' | 'openai'

/** This computer's hearing setting (app_settings `mixing_hearing`, never synced): off until an administrator turns it on, because the audio leaves the computer. */
export interface HearingSettings {
  allowed: boolean
  provider: HearingProvider
  /** The provider's model; its default when empty. */
  model: string
  /** Codex conversations run on GPT-6.3 Astra and hear clips themselves, in their own turn. */
  codex: boolean
  /** OpenRouter's key (sealed at rest); '' when none is saved. */
  openrouterApiKey: string
  /** OpenRouter's address, or another OpenAI-compatible one; the key is sent only there. */
  openrouterBaseUrl: string
}
