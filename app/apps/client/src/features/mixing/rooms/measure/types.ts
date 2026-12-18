/** One speaker's sweep, as measure_speakers reports it. */
export type SpeakerOutcome =
  | {
      speakerId: string
      ok: true
      peakDbfs: number
      warnings: string[]
      /** The speaker measured with it, on the same mix. */
      sharedWith?: string
    }
  | { speakerId: string; ok: false; error: string }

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
