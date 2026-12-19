export type HearingProvider = 'gemini' | 'openrouter' | 'openai'

/** app_hearing_settings: whether agents may send clips off this computer to be heard, and where. */
export interface HearingSettings {
  allowed: boolean
  provider: HearingProvider
  model: string
  codex: boolean
  openrouterBaseUrl: string
  /** Which keys are set (never a key). */
  keys: Record<HearingProvider, boolean>
  /** Whether this person may turn it on or choose where clips go: administrators only. */
  canAllow?: boolean
}

export interface HearingChange {
  allowed?: boolean
  provider?: HearingProvider
  model?: string
  codex?: boolean
  openrouterApiKey?: string
  openrouterBaseUrl?: string
}
