import { getSetting } from '../../settings'

/** The Gemini and OpenAI keys Settings › Live translation keeps (opened: the server's own read); '' for one not set. */
export function liveTranslationKeys(): { gemini: string; openai: string } {
  const value = getSetting('app_settings', 'live_translation_settings')?.value
  const saved = value
    ? (JSON.parse(value) as { geminiApiKey?: string; openaiApiKey?: string })
    : {}
  return { gemini: saved.geminiApiKey ?? '', openai: saved.openaiApiKey ?? '' }
}
