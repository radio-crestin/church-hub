import { useCallback, useEffect, useRef, useState } from 'react'

import { usePermissions } from '~/provider/permissions-provider'
import { createLogger } from '~/utils/logger'
import { serverFetch } from '~/utils/serverFetch'
import type {
  TranslationProblem,
  TranslationProblemCode,
} from '../utils/translationProblem'

const logger = createLogger('app:live-translation')

export type TranslationEngine = 'openai' | 'gemini'
export type OutputModality = 'audio_text' | 'text_only'

/** The listeners' room and the link that opens it (/api/live-translation/stream-secret). */
interface StreamLink {
  secret: string
  link: string
}

export interface TranscriptionEntry {
  id: string
  text: string
  type: 'source' | 'translation'
  targetId?: string
  targetLanguage?: string
  timestamp: number
}

export interface TargetState {
  id: string
  targetLanguage: string
  voiceName: string
  outputAudioLevel: number
  listenerCount: number
}

export interface LiveTranslationState {
  isActive: boolean
  engine: TranslationEngine
  outputModality: OutputModality
  sourceLanguage: string
  inputAudioLevel: number
  outputAudioLevel: number
  transcription: TranscriptionEntry[]
  targets: TargetState[]
  primaryTargetId?: string
  error?: string
  errorCode?: TranslationProblemCode
  startedAt: number | null
}

export interface AudioDevice {
  id: number
  name: string
  inputChannels: number
  outputChannels: number
  isDefaultInput: boolean
  isDefaultOutput: boolean
  sampleRates: number[]
}

const LANGUAGES = [
  { code: 'ro', name: 'Romanian' },
  { code: 'en', name: 'English' },
  { code: 'de', name: 'German' },
  { code: 'fr', name: 'French' },
  { code: 'es', name: 'Spanish' },
  { code: 'it', name: 'Italian' },
  { code: 'hu', name: 'Hungarian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ru', name: 'Russian' },
  { code: 'uk', name: 'Ukrainian' },
  { code: 'pl', name: 'Polish' },
  { code: 'nl', name: 'Dutch' },
  { code: 'ar', name: 'Arabic' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
] as const

const GEMINI_VOICES = [
  'Kore',
  'Puck',
  'Charon',
  'Fenrir',
  'Aoede',
  'Leda',
  'Orus',
  'Zephyr',
] as const

const OPENAI_VOICES = [
  'alloy',
  'ash',
  'ballad',
  'coral',
  'echo',
  'sage',
  'shimmer',
  'verse',
] as const

export { GEMINI_VOICES, LANGUAGES, OPENAI_VOICES }

export function voicesForEngine(engine: TranslationEngine): readonly string[] {
  return engine === 'gemini' ? GEMINI_VOICES : OPENAI_VOICES
}

export function defaultVoiceForEngine(engine: TranslationEngine): string {
  return engine === 'gemini' ? 'Kore' : 'alloy'
}

export type OutputMode = 'device' | 'webrtc' | 'both'

export interface TranslationTarget {
  id: string
  targetLanguage: string
  voiceName: string
}

export interface LiveTranslationSettings {
  engine: TranslationEngine
  outputModality: OutputModality
  sourceLanguage: string
  targets: TranslationTarget[]
  primaryTargetId?: string
  openaiApiKey: string
  geminiApiKey: string
  /** Sent instead of the keys to users who may not change settings. */
  openaiKeySet?: boolean
  geminiKeySet?: boolean
  inputDeviceId: number | null
  outputDeviceId: number | null
  outputMode: OutputMode
}

function genTargetId(): string {
  return `tgt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

const DEFAULT_TARGET: TranslationTarget = {
  id: 'placeholder',
  targetLanguage: 'en',
  voiceName: 'alloy',
}

const DEFAULT_SETTINGS: LiveTranslationSettings = {
  engine: 'openai',
  outputModality: 'audio_text',
  sourceLanguage: 'ro',
  targets: [DEFAULT_TARGET],
  openaiApiKey: '',
  geminiApiKey: '',
  inputDeviceId: null,
  outputDeviceId: null,
  outputMode: 'device',
}

const DEFAULT_STATE: LiveTranslationState = {
  isActive: false,
  engine: 'openai',
  outputModality: 'audio_text',
  sourceLanguage: 'ro',
  inputAudioLevel: 0,
  outputAudioLevel: 0,
  transcription: [],
  targets: [],
  startedAt: null,
}

export function useLiveTranslation() {
  const [state, setState] = useState<LiveTranslationState>(DEFAULT_STATE)
  const [settings, setSettings] =
    useState<LiveTranslationSettings>(DEFAULT_SETTINGS)
  const [audioDevices, setAudioDevices] = useState<AudioDevice[]>([])
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const [streamSecret, setStreamSecret] = useState<string>('')
  const [streamUrl, setStreamUrl] = useState<string>('')
  const [startError, setStartError] = useState<TranslationProblem | null>(null)
  const mayEditSettings = usePermissions().hasPermission('settings.edit')
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    serverFetch(`/api/live-translation/settings`)
      .then((res) => res.json())
      .then((data: Partial<LiveTranslationSettings>) => {
        // Migrate legacy gemini-api-key in localStorage
        const lsKey = localStorage.getItem('gemini-api-key') || ''
        const targets =
          Array.isArray(data.targets) && data.targets.length > 0
            ? data.targets
            : [{ ...DEFAULT_TARGET, id: genTargetId() }]
        const engine: TranslationEngine =
          data.engine === 'gemini' ? 'gemini' : 'openai'
        const outputModality: OutputModality =
          data.outputModality === 'text_only' ? 'text_only' : 'audio_text'
        const merged: LiveTranslationSettings = {
          ...DEFAULT_SETTINGS,
          ...data,
          engine,
          outputModality,
          targets,
          primaryTargetId: data.primaryTargetId || targets[0]?.id,
          geminiApiKey: data.geminiApiKey || lsKey,
          openaiApiKey: data.openaiApiKey || '',
        }
        setSettings(merged)
        setSettingsLoaded(true)
        if (!data.geminiApiKey && lsKey) {
          serverFetch(`/api/live-translation/settings`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(merged),
          }).then(() => localStorage.removeItem('gemini-api-key'))
        }
      })
      .catch(() => setSettingsLoaded(true))
  }, [])

  useEffect(() => {
    serverFetch(`/api/live-translation/devices`)
      .then((res) => res.json())
      .then(
        (data: {
          devices: AudioDevice[]
          defaultInputId: number
          defaultOutputId: number
        }) => {
          setAudioDevices(Array.isArray(data.devices) ? data.devices : [])
        },
      )
      .catch(() => {})
  }, [])

  useEffect(() => {
    serverFetch(`/api/live-translation/stream-secret`)
      .then((res) => res.json())
      .then((data: StreamLink) => {
        setStreamSecret(data.secret)
        setStreamUrl(data.link)
      })
      .catch(() => {})
  }, [])

  const saveSettings = useCallback((next: LiveTranslationSettings) => {
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
    saveTimeoutRef.current = setTimeout(() => {
      serverFetch(`/api/live-translation/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      }).catch(() => {})
    }, 500)
  }, [])

  const updateSetting = useCallback(
    <K extends keyof LiveTranslationSettings>(
      key: K,
      value: LiveTranslationSettings[K],
    ) => {
      setStartError(null)
      setSettings((prev) => {
        const next = { ...prev, [key]: value }
        saveSettings(next)
        return next
      })
    },
    [saveSettings],
  )

  const setEngine = useCallback(
    (engine: TranslationEngine) => {
      setStartError(null)
      setSettings((prev) => {
        const wasDefaultVoice = (t: TranslationTarget) =>
          (prev.engine === 'gemini' ? GEMINI_VOICES : OPENAI_VOICES).includes(
            t.voiceName as never,
          )
        // Migrate voices that are not valid in the new engine
        const newDefaultVoice = defaultVoiceForEngine(engine)
        const targets = prev.targets.map((t) =>
          wasDefaultVoice(t) ? { ...t, voiceName: newDefaultVoice } : t,
        )
        const next = { ...prev, engine, targets }
        saveSettings(next)
        return next
      })
    },
    [saveSettings],
  )

  const addTarget = useCallback(
    (targetLanguage = 'en') => {
      setSettings((prev) => {
        if (prev.targets.some((t) => t.targetLanguage === targetLanguage)) {
          return prev
        }
        const newTarget: TranslationTarget = {
          id: genTargetId(),
          targetLanguage,
          voiceName: defaultVoiceForEngine(prev.engine),
        }
        const next = { ...prev, targets: [...prev.targets, newTarget] }
        saveSettings(next)
        return next
      })
    },
    [saveSettings],
  )

  const removeTarget = useCallback(
    (id: string) => {
      setSettings((prev) => {
        if (prev.targets.length <= 1) return prev
        const targets = prev.targets.filter((t) => t.id !== id)
        const primaryTargetId =
          prev.primaryTargetId === id ? targets[0]?.id : prev.primaryTargetId
        const next = { ...prev, targets, primaryTargetId }
        saveSettings(next)
        return next
      })
    },
    [saveSettings],
  )

  const updateTarget = useCallback(
    (id: string, patch: Partial<Omit<TranslationTarget, 'id'>>) => {
      setSettings((prev) => {
        const targets = prev.targets.map((t) =>
          t.id === id ? { ...t, ...patch } : t,
        )
        const next = { ...prev, targets }
        saveSettings(next)
        return next
      })
    },
    [saveSettings],
  )

  const setPrimaryTarget = useCallback(
    (id: string) => {
      updateSetting('primaryTargetId', id)
    },
    [updateSetting],
  )

  // WebSocket listeners
  useEffect(() => {
    function handleMessage(event: Event) {
      const detail = (event as CustomEvent).detail
      if (!detail) return

      if (detail.type === 'translation_state') {
        setState(detail.payload)
      } else if (detail.type === 'translation_audio_level') {
        const { level, type, targetId } = detail.payload
        setState((prev) => {
          if (type === 'input') {
            return { ...prev, inputAudioLevel: level }
          }
          // output: update per-target level + top-level if primary
          const targets = prev.targets.map((t) =>
            t.id === targetId ? { ...t, outputAudioLevel: level } : t,
          )
          const outputAudioLevel =
            !prev.primaryTargetId || prev.primaryTargetId === targetId
              ? level
              : prev.outputAudioLevel
          return { ...prev, targets, outputAudioLevel }
        })
      } else if (detail.type === 'translation_transcription') {
        const action = detail.action as 'add' | 'update'
        const entry = detail.payload as TranscriptionEntry
        setState((prev) => {
          if (action === 'update') {
            return {
              ...prev,
              transcription: prev.transcription.map((e) =>
                e.id === entry.id ? entry : e,
              ),
            }
          }
          return {
            ...prev,
            transcription: [...prev.transcription, entry].slice(-200),
          }
        })
      }
    }

    window.addEventListener('live-translation-message', handleMessage)
    return () =>
      window.removeEventListener('live-translation-message', handleMessage)
  }, [])

  const apiKey =
    settings.engine === 'gemini' ? settings.geminiApiKey : settings.openaiApiKey

  const hasApiKey =
    apiKey.length > 0 ||
    !!(settings.engine === 'gemini'
      ? settings.geminiKeySet
      : settings.openaiKeySet)

  // The page always keeps at least one target language, so the key is the
  // only setting that can keep Start disabled.
  const canStart = settingsLoaded && hasApiKey && !state.isActive

  const runningError: TranslationProblem | null = state.error
    ? { code: state.errorCode ?? 'unknown', detail: state.error }
    : null
  const problem: TranslationProblem | null =
    settingsLoaded && !hasApiKey
      ? { code: 'api_key_missing' }
      : (startError ?? runningError)

  const startTranslation = useCallback(async () => {
    if (!canStart) return
    setStartError(null)
    const res = await requestStart({
      engine: settings.engine,
      outputModality: settings.outputModality,
      sourceLanguage: settings.sourceLanguage,
      targets: settings.targets,
      primaryTargetId: settings.primaryTargetId,
      openaiApiKey: settings.openaiApiKey,
      geminiApiKey: settings.geminiApiKey,
      inputDeviceId: settings.inputDeviceId,
      outputDeviceId: settings.outputDeviceId,
      outputMode: settings.outputMode,
    })
    if (!res.ok) {
      setStartError(res.problem)
      return
    }

    setState((prev) => ({
      ...prev,
      isActive: true,
      engine: settings.engine,
      outputModality: settings.outputModality,
      sourceLanguage: settings.sourceLanguage,
      primaryTargetId: settings.primaryTargetId,
      startedAt: Date.now(),
      error: undefined,
      transcription: [],
      targets: settings.targets.map((t) => ({
        id: t.id,
        targetLanguage: t.targetLanguage,
        voiceName: t.voiceName,
        outputAudioLevel: 0,
        listenerCount: 0,
      })),
    }))
  }, [canStart, settings])

  const stopTranslation = useCallback(async () => {
    await serverFetch(`/api/live-translation/stop`, {
      method: 'POST',
    }).catch(() => {})
    setState((prev) => ({
      ...prev,
      isActive: false,
      inputAudioLevel: 0,
      outputAudioLevel: 0,
      startedAt: null,
    }))
  }, [])

  const clearTranscription = useCallback(async () => {
    await serverFetch(`/api/live-translation/clear`, {
      method: 'POST',
    }).catch(() => {})
    setState((prev) => ({ ...prev, transcription: [] }))
  }, [])

  const resetSecret = useCallback(async () => {
    const res = await serverFetch(`/api/live-translation/stream-secret/reset`, {
      method: 'POST',
    })
    if (res.ok) {
      const data = (await res.json()) as StreamLink
      setStreamSecret(data.secret)
      setStreamUrl(data.link)
    }
  }, [])

  return {
    state,
    settings,
    settingsLoaded,
    apiKey,
    hasApiKey,
    audioDevices,
    streamUrl,
    streamSecret,
    canStart,
    problem,
    mayEditSettings,
    updateSetting,
    setEngine,
    addTarget,
    removeTarget,
    updateTarget,
    setPrimaryTarget,
    startTranslation,
    stopTranslation,
    clearTranscription,
    resetSecret,
  }
}

type StartResult = { ok: true } | { ok: false; problem: TranslationProblem }

/** POST /api/live-translation/start, its refusal named by a problem code. */
async function requestStart(body: object): Promise<StartResult> {
  let res: Response
  try {
    res = await serverFetch(`/api/live-translation/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch (error) {
    logger.error('start request failed', error)
    return { ok: false, problem: { code: 'network' } }
  }
  if (res.ok) return { ok: true }
  if (res.status === 403) return { ok: false, problem: { code: 'not_allowed' } }
  const err = (await res.json().catch(() => ({}))) as {
    error?: string
    code?: TranslationProblemCode
  }
  return {
    ok: false,
    problem: { code: err.code ?? 'unknown', detail: err.error },
  }
}
