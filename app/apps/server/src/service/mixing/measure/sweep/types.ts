import type { PlanText } from '../../planText/planText'
import type { SimulatedSpeaker, SimulationOverrides } from '../simulate/types'
import type { SweepSettings } from '../store/types'

/** How loud the sweeps may be and how long they play. */
export interface LevelChoice {
  /** The loudest digital stimulus ever played (dBFS). */
  maxLevelDbfs: number
  /** The mic peak the sweep aims for (dBFS). */
  targetPeakDbfs: number
  durationS: number
  /** Sweeps played per speaker, their recordings averaged: each doubling wins back 3 dB of SNR. */
  repeats: number
}

export type LevelPreset = 'normal' | 'quiet'

/** measure_speakers' input, its defaults filled in. */
export interface MeasureSpeakersInput {
  roomId?: string
  setupId: string
  micPositionId: string
  speakerIds?: string[]
  measurementId?: string
  kind: 'sweep' | 'verification'
  stimulus: { channel?: number; playbackChannel?: number }
  sweep: { f1: number; f2: number; durationS?: number }
  level: LevelPreset
  targetPeakDbfs?: number
  maxLevelDbfs?: number
  repeats?: number
  muteOtherSources: boolean
  userAgreed: boolean
  /** The user confirmed measuring while the service is streamed or recorded. */
  allowWhileLive: boolean
  /** A dry run with no console or sound card: the room synthesised from its geometry, these fields overriding it. */
  simulate: false | SimulationOverrides
  /** Per speaker id: simulation fields for that speaker alone. */
  simulateOverrides?: Record<string, SimulationOverrides>
}

/** measure.sweep's answer: the recording written, and how it went. */
export interface SweepAnswer {
  path: string
  sampleRate: number
  frames: number
  peakDbfs: number
  /** The noise's RMS and peak in the silence before the sweep. */
  noiseFloorDbfs: number
  noisePeakDbfs: number
  droppedFrames: number
  starvedFrames: number
  sweep: SweepSettings
}

/** Where a speaker's sweep plays and is recorded. */
export interface SweepRig {
  /** The audio process's device id. */
  device: string
  /** The device's output that plays the stimulus (1-based). */
  output: number
  /** The device's input carrying the mic (1-based). */
  input: number
  sampleRate: number
  /** Recorded after each sweep: long enough for the room's reverberation to die away (s). */
  silenceS: number
  /** Stops the sweep playing when the caller gives up. */
  signal?: AbortSignal
}

/** One speaker's sweep, as measure_speakers reports it. */
export type SpeakerOutcome =
  | {
      speakerId: string
      ok: true
      peakDbfs: number
      noiseFloorDbfs?: number
      /** The stimulus level the sweep played at (dBFS). */
      playedDbfs?: number
      warnings: string[]
      /** The warnings as the app says them, in the same order. */
      warningTexts: PlanText[]
      sharedWith?: string
      routing?: unknown
      /** A dry run: the room as it was synthesised for this speaker. */
      simulation?: SimulatedSpeaker
    }
  | {
      speakerId: string
      ok: false
      error: string
      /** The error as the app says it, when it is one of the measurement's own. */
      errorText?: PlanText
    }
