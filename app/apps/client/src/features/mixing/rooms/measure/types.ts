import type { PlanText } from '../../types'

/** One speaker's sweep, as measure_speakers reports it. */
export type SpeakerOutcome =
  | {
      speakerId: string
      ok: true
      peakDbfs: number
      warnings: string[]
      /** The warnings as the app says them, in the same order. */
      warningTexts?: PlanText[]
      /** The speaker measured with it, on the same mix. */
      sharedWith?: string
    }
  | {
      speakerId: string
      ok: false
      error: string
      /** The error as the app says it, when it is one of the measurement's own. */
      errorText?: PlanText
    }

/** measure_speakers' answer (the fields the Measurement tab reads). */
export interface SweepRun {
  measurementId: string
  results: SpeakerOutcome[]
  /** Mic positions measured so far in this measurement. */
  positionsSoFar: string[]
}

/** measure_speakers' input. */
export interface SweepRequest {
  roomId: string
  setupId: string
  micPositionId: string
  speakerIds: string[]
  measurementId?: string
  level: 'normal' | 'quiet'
  stimulus: { channel?: number; playbackChannel?: number }
  /** Mute every strip feeding the measured mix (the person in the app agreed). */
  muteOtherSources: boolean
  userAgreed: boolean
}

/** What runs on the chosen console (capture_get_setup's `measurement`). */
export interface MeasurementState {
  /** The measurement running now, by anyone. */
  running: {
    consoleId: string
    roomId: string
    measurementId: string
    /** ISO time. */
    since: string
  } | null
  /** The test routing an interrupted measurement left on the console, put back at the next connect or measurement. */
  leftRouting: {
    consoleId: string
    groupId: string
    roomId: string
    speakerId: string
    /** ISO time. */
    at: string
  } | null
}
