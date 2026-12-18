import type { MeasureStep } from '../types'

export interface RoutingInput {
  /** Default: the active console's room. */
  roomId?: string
  speakerId: string
  /** The channel that plays the computer's test signal (X Air: its USB return; X32: a channel routed from the card). */
  stimulusChannel: number
  /** sweep: the mix's EQ goes off too; verification keeps it (it holds the corrections being checked). */
  kind: 'sweep' | 'verification'
  /** The measurement mic's channel: never the stimulus, never muted. */
  micChannel?: number
  /** The user agreed to mute more than MUTE_WITHOUT_ASKING strips feeding the mix. */
  muteOtherSources?: boolean
}

/** How the test signal reaches the speaker's mix. */
export interface StimulusFeed {
  bus?: number
  /** A linked bus pair, "1-2": one send feeds both, panned to the speaker's side. */
  linkedPair?: string
  /** "Bus 3 send at 0 dB", "main L/R, pan -100 (left)". */
  feed: string
  /** X Air: a hard-panned linked send reaches its side this much louder (dB). */
  panLawDb?: number
}

/** What a measurement's routing writes, and what it found. */
export interface RoutingPlan {
  steps: MeasureStep[]
  stimulus: {
    strip: string
    /** X Air: the USB return the channel plays, what the computer must play on; null on an X32 (the card routing is the user's). */
    playbackChannel: number | null
  }
  routing: StimulusFeed
  /** The strips and mixes muted for the measurement. */
  muted: string[]
  notes: string[]
  warnings: string[]
}

/**
 * A measurement's routing on the console, kept on disk until it is put back:
 * an interrupted measurement's is put back when the console next connects.
 */
export interface PendingRestore {
  consoleId: string
  /** The routing's change set (Changes): undoing it puts everything back. */
  groupId: string
  roomId: string
  speakerId: string
  /** ISO time. */
  at: string
}
