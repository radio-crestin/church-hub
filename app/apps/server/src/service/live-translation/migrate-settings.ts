import { randomBytes } from 'node:crypto'

import { defaultVoiceForEngine, GEMINI_VOICES, OPENAI_VOICES } from './engines'
import type {
  OutputModality,
  TranslationEngine,
  TranslationTarget,
} from './types'

export interface PersistedSettings {
  engine: TranslationEngine
  outputModality: OutputModality
  sourceLanguage: string
  targets: TranslationTarget[]
  primaryTargetId?: string
  geminiApiKey?: string
  openaiApiKey?: string
  inputDeviceId?: string | null
  outputDeviceId?: string | null
  outputMode?: 'device' | 'webrtc' | 'both'
}

const ENGINE_VOICES: Record<TranslationEngine, readonly string[]> = {
  gemini: GEMINI_VOICES,
  openai: OPENAI_VOICES,
}

/**
 * The engine the settings run on. Those saved before there was a choice
 * (no `engine`) ran on Gemini: they stay on it when they hold its key; the
 * shipped settings, never set up, take the default engine.
 */
function savedEngine(obj: Record<string, unknown>): TranslationEngine {
  if (obj.engine === 'gemini' || obj.engine === 'openai') return obj.engine
  const geminiKey = typeof obj.geminiApiKey === 'string' && obj.geminiApiKey
  return geminiKey ? 'gemini' : defaultSettings().engine
}

/**
 * A voice the engine has: the saved one, else the engine's default. The
 * shipped settings name Gemini's "Kore" while OpenAI is the default engine.
 */
function engineVoice(engine: TranslationEngine, saved: unknown): string {
  return typeof saved === 'string' && ENGINE_VOICES[engine].includes(saved)
    ? saved
    : defaultVoiceForEngine(engine)
}

export function generateTargetId(): string {
  return `tgt-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
}

export function defaultSettings(): PersistedSettings {
  return {
    engine: 'openai',
    outputModality: 'audio_text',
    sourceLanguage: 'ro',
    targets: [
      {
        id: generateTargetId(),
        targetLanguage: 'en',
        voiceName: defaultVoiceForEngine('openai'),
      },
    ],
    geminiApiKey: '',
    openaiApiKey: '',
    inputDeviceId: null,
    outputDeviceId: null,
    outputMode: 'device',
  }
}

/**
 * Migrate legacy single-target settings shape
 *   { sourceLanguage, targetLanguage, voiceName, geminiApiKey, ... }
 * into the multi-target shape with targets[]. Also fills in defaults for
 * fields added later (engine, outputModality).
 */
export function migrateSettings(raw: unknown): PersistedSettings {
  const obj = (raw as Record<string, unknown>) || {}
  const defaults = defaultSettings()
  const engine = savedEngine(obj)

  let targets: TranslationTarget[]
  if (Array.isArray(obj.targets) && obj.targets.length > 0) {
    targets = (obj.targets as Array<Record<string, unknown>>).map((t) => ({
      id: typeof t.id === 'string' ? t.id : generateTargetId(),
      targetLanguage:
        typeof t.targetLanguage === 'string' ? t.targetLanguage : 'en',
      voiceName: engineVoice(engine, t.voiceName),
    }))
  } else {
    targets = [
      {
        id: generateTargetId(),
        targetLanguage:
          typeof obj.targetLanguage === 'string' ? obj.targetLanguage : 'en',
        voiceName: engineVoice(engine, obj.voiceName),
      },
    ]
  }

  const outputModality: OutputModality =
    obj.outputModality === 'text_only' ? 'text_only' : 'audio_text'

  return {
    engine,
    outputModality,
    sourceLanguage:
      typeof obj.sourceLanguage === 'string' ? obj.sourceLanguage : 'ro',
    targets,
    primaryTargetId:
      typeof obj.primaryTargetId === 'string'
        ? obj.primaryTargetId
        : targets[0]?.id,
    geminiApiKey:
      typeof obj.geminiApiKey === 'string' ? obj.geminiApiKey : undefined,
    openaiApiKey:
      typeof obj.openaiApiKey === 'string' ? obj.openaiApiKey : undefined,
    // Numbers name the cards of a sound library the app no longer has.
    inputDeviceId:
      typeof obj.inputDeviceId === 'string' ? obj.inputDeviceId : null,
    outputDeviceId:
      typeof obj.outputDeviceId === 'string' ? obj.outputDeviceId : null,
    outputMode:
      obj.outputMode === 'device' ||
      obj.outputMode === 'webrtc' ||
      obj.outputMode === 'both'
        ? obj.outputMode
        : defaults.outputMode,
  }
}
