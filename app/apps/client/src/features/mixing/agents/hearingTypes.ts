/** Who hears clips: Codex, signed in with ChatGPT, or a service with a key. */
export type HearingProvider = 'codex' | KeyedHearingProvider
export type KeyedHearingProvider = 'gemini' | 'openrouter' | 'openai'

/** app_hearing_settings: whether agents may send clips off this computer to be heard, and where. */
export interface HearingSettings {
  allowed: boolean
  provider: HearingProvider
  model: string
  openrouterBaseUrl: string
  /** Which keys are set (never a key). */
  keys: Record<KeyedHearingProvider, boolean>
  /** Whether this person may turn it on or choose where clips go: administrators only. */
  canAllow?: boolean
}

export interface HearingChange {
  allowed?: boolean
  provider?: HearingProvider
  model?: string
  openrouterApiKey?: string
  openrouterBaseUrl?: string
}

/** app_hearing_codex: whether this computer's Codex can listen, or what is missing. */
export interface CodexEar {
  state: 'ready' | 'notInstalled' | 'signedOut' | 'apiKey' | 'tooOld'
}

/** app_hearing_codex_sign_in: Codex's own sign-in page. */
export interface CodexSignIn {
  url: string
}
