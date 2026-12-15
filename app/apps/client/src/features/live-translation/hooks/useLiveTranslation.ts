import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { usePermissions } from '~/provider/permissions-provider'
import { createLogger } from '~/utils/logger'
import { serverFetch } from '~/utils/serverFetch'
import {
  audioDevicesQuery,
  liveTranslationSettingsQuery,
  streamLinkQuery,
} from './liveTranslationQueries'
import type {
  TranslationProblem,
  TranslationProblemCode,
} from '../utils/translationProblem'

const logger = createLogger('app:live-translation')

export type TranslationEngine = 'openai' | 'gemini'
export type OutputModality = 'audio_text' | 'text_only'

/** The listeners' room and the link that opens it (/api/live-translation/stream-secret). */
export interface StreamLink {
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

/** The languages a translation speaks or reads, named by useLanguageName. */
const LANGUAGE_CODES = [
  'ro',
  'en',
  'de',
  'fr',
  'es',
  'it',
  'hu',
  'pt',
  'ru',
  'uk',
  'pl',
  'nl',
  'ar',
  'zh',
  'ja',
  'ko',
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

export { GEMINI_VOICES, LANGUAGE_CODES, OPENAI_VOICES }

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

/** The saved settings with the defaults filled in (and the old browser-kept Gemini key). */
function withDefaults(
  data: Partial<LiveTranslationSettings>,
): LiveTranslationSettings {
  const lsKey = localStorage.getItem('gemini-api-key') || ''
  const targets =
    Array.isArray(data.targets) && data.targets.length > 0
      ? data.targets
      : [{ ...DEFAULT_TARGET, id: genTargetId() }]
  const engine: TranslationEngine =
    data.engine === 'gemini' ? 'gemini' : 'openai'
  const outputModality: OutputModality =
    data.outputModality === 'text_only' ? 'text_only' : 'audio_text'
  return {
    ...DEFAULT_SETTINGS,
    ...data,
    engine,
    outputModality,
    targets,
    primaryTargetId: data.primaryTargetId || targets[0]?.id,
    geminiApiKey: data.geminiApiKey || lsKey,
    openaiApiKey: data.openaiApiKey || '',
  }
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
  const [startError, setStartError] = useState<TranslationProblem | null>(null)
  const mayEditSettings = usePermissions().hasPermission('settings.edit')
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const queryClient = useQueryClient()

  // Read through React Query, so a page warmed ahead (warmLiveTranslationPage)
  // shows them in its first frame.
  const savedSettings = useQuery(liveTranslationSettingsQuery())
  const { data: audioDevices = [] } = useQuery(audioDevicesQuery())
  const { data: streamLink } = useQuery(streamLinkQuery())
  const streamSecret = streamLink?.secret ?? ''
  const streamUrl = streamLink?.link ?? ''

  const loadedSettings = useMemo(
    () => (savedSettings.data ? withDefaults(savedSettings.data) : null),
    [savedSettings.data],
  )
  const settingsLoaded = loadedSettings !== null || savedSettings.isError
  // The operator's changes, kept over what was loaded (and saved, debounced).
  const [editedSettings, setEditedSettings] =
    useState<LiveTranslationSettings | null>(null)
  const settings = editedSettings ?? loadedSettings ?? DEFAULT_SETTINGS
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const setSettings = useCallback(
    (update: (prev: LiveTranslationSettings) => LiveTranslationSettings) => {
      setEditedSettings((edited) => update(edited ?? settingsRef.current))
    },
    [],
  )

  // The Gemini key once kept in this browser moves to the server.
  useEffect(() => {
    const lsKey = localStorage.getItem('gemini-api-key')
    if (!loadedSettings || savedSettings.data?.geminiApiKey || !lsKey) return
    serverFetch(`/api/live-translation/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(loadedSettings),
    })
      .then((res) => {
        if (res.ok) localStorage.removeItem('gemini-api-key')
        else logger.warn(`Moving the Gemini key failed: ${res.status}`)
      })
      .catch((error: unknown) =>
        logger.warn('Moving the Gemini key failed', error),
      )
  }, [loadedSettings, savedSettings.data])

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
      queryClient.setQueryData(streamLinkQuery().queryKey, data)
    }
  }, [queryClient])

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
