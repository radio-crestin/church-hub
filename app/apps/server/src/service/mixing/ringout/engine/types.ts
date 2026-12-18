import type {
  DetectOptions,
  FeedbackCandidate,
  SpectrumFrame,
  StandingPeak,
} from '../detect/types'
import type { Notch, NotchOptions } from '../notches/types'

/** The ring-out's hands and ears on a console. */
export interface LoopProbe {
  /** Sets the gain being raised (an output's fader or the mic's send), dB; returns where the console put it. */
  setLevel(db: number): Promise<number>
  /** The next analyser frame of what the mic hears, and the mic's meter now (dBFS). */
  read(): Promise<{ frame: SpectrumFrame; levelDbfs: number }>
  /** Writes (or deepens) a notch; returns it with its EQ band. */
  notch(notch: Notch): Promise<Notch>
}

export interface RingOutLimits {
  /** The gain now: where the run starts and what a safety stop goes back to. */
  startDb: number
  /** Never above this, dB. */
  maxDb: number
  /** Each raise, dB. */
  stepDb: number
  /** Pull back this much the moment something rings, dB. */
  backOffDb: number
  /** The mic's meter must stay below this; above it the gain goes straight back to the start. */
  maxLevelDbfs: number
  /** Stop when a ring would need more notches than this (deepening one doesn't count). */
  maxNotches: number
  /** Frames read after each raise. */
  framesPerStep: number
  /** Safety stops before giving up. */
  maxSafetyStops: number
  /** Where to leave the gain: the most it reached without ringing minus `marginDb`, or back at the start. */
  finish: 'safe' | 'start'
  marginDb: number
  /** Stop raising at the first ring: back off, notch it, and end there. */
  stopAtFirstRing: boolean
}

/** However a run is set up, the gain never goes above this (dB)… */
export const HARD_MAX_DB = 6
/** …never more than this per step (dB)… */
export const MAX_STEP_DB = 3
/** …the mic's safety stop is never above this (dBFS)… */
export const HARD_MAX_LEVEL_DBFS = -1
/** …and no more notches than this. */
export const HARD_MAX_NOTCHES = 6

export const RING_OUT_DEFAULTS: Omit<RingOutLimits, 'startDb'> = {
  maxDb: 0,
  stepDb: 1,
  backOffDb: 6,
  maxLevelDbfs: -6,
  maxNotches: 4,
  framesPerStep: 6,
  maxSafetyStops: 2,
  finish: 'safe',
  marginDb: 3,
  stopAtFirstRing: false,
}

export type RingOutEvent =
  | {
      kind: 'ring'
      atDb: number
      candidate: FeedbackCandidate
      notch: Notch
      deepened: boolean
    }
  | { kind: 'safety-stop'; atDb: number; levelDbfs: number; reason: string }

export interface RingOutStep {
  levelDb: number
  peakDbfs: number
  rings: FeedbackCandidate[]
}

/**
 * Why a run ended: the ceiling, too many notches, the first ring (asked for), the mic's safety stop, someone stopped
 * it, a service went live, it ran out of time, the meters stopped coming, or an error.
 */
export type StopReason =
  | 'reached-max'
  | 'max-notches'
  | 'first-ring'
  | 'safety'
  | 'stopped'
  | 'live'
  | 'timeout'
  | 'meters-stale'
  | 'error'

export interface RingOutResult {
  startDb: number
  /** The first gain at which anything rang (before any notch): the gain before feedback as found. */
  firstRingDb: number | null
  /** The most the gain reached without anything ringing, after the notches. */
  stableDb: number
  /** Where the gain was left. */
  finalDb: number
  /** What the notches bought: stableDb − (firstRingDb − one step). */
  gainedDb: number | null
  notches: Notch[]
  events: RingOutEvent[]
  steps: RingOutStep[]
  /** Peaks the mic heard that weren't the loop's (hum, a fan). */
  standing: StandingPeak[]
  stoppedBecause: StopReason
  error?: string
  limits: RingOutLimits
}

export interface RingOutOptions {
  detect?: Partial<DetectOptions>
  notch?: Partial<NotchOptions>
  /** Aborting stops the run; its reason ('stopped' | 'live' | 'timeout' | 'meters-stale') is why. */
  signal?: AbortSignal
  /** Told after every step and event. */
  onProgress?: (update: {
    levelDb: number
    event?: RingOutEvent
    step?: RingOutStep
  }) => void
}
