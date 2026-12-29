import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import type { LanguageModel } from 'ai'

import { liveTranslationKeys } from './liveTranslationKeys'
import type { KeyedHearingSettings } from './types'
import { MixingConflictError } from '../console/mixingErrors'

/**
 * The model that hears a clip, as the setting chooses it. Base URLs are given explicitly, so the machine's
 * OPENAI_BASE_URL and the like never redirect a key. OpenAI and OpenRouter take audio through Chat Completions
 * (`input_audio`), Gemini as inline data.
 */
export function hearingModel(settings: KeyedHearingSettings): LanguageModel {
  const keys = liveTranslationKeys()
  switch (settings.provider) {
    case 'gemini':
      if (!keys.gemini)
        throw missingKey('a Gemini key in Settings › Live translation')
      return createGoogleGenerativeAI({
        apiKey: keys.gemini,
        baseURL: 'https://generativelanguage.googleapis.com/v1beta',
      })(settings.model)
    case 'openai':
      if (!keys.openai)
        throw missingKey('an OpenAI key in Settings › Live translation')
      return createOpenAI({
        apiKey: keys.openai,
        baseURL: 'https://api.openai.com/v1',
      }).chat(settings.model)
    case 'openrouter':
      if (!settings.openrouterApiKey) {
        throw missingKey(
          'an OpenRouter key in Settings › Mixing › Listening and analysis',
        )
      }
      return createOpenAI({
        apiKey: settings.openrouterApiKey,
        baseURL: settings.openrouterBaseUrl,
        headers: { 'X-Title': 'Church Hub' },
      }).chat(settings.model)
  }
}

const missingKey = (what: string) =>
  new MixingConflictError(
    `Hearing needs ${what}: an administrator adds it there, then ask again.`,
  )
