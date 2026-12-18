import { INSTRUMENT_NAME, VOICE_PATTERNS, type VoiceRole } from './voiceNames'

/** Who a channel's name says sings into it ("Lead Vox", "BV 1", "Cor", "Amvon"); null for an instrument or nothing. */
export function guessVoiceRole(name: string): VoiceRole | null {
  if (!name.trim() || INSTRUMENT_NAME.test(name)) return null
  return VOICE_PATTERNS.find(([, pattern]) => pattern.test(name))?.[0] ?? null
}
