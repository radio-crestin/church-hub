/** A ring-out as the ringout_* tools return it (service/mixing/ringout/run/ringOutView.ts). */

import type { MixerTag } from '../../types'

export type RingOutInto = { kind: 'bus'; number: number } | { kind: 'main' }

export type RingOutRaise = 'send' | 'output'

export type RingOutStopReason =
  | 'reached-max'
  | 'max-notches'
  | 'first-ring'
  | 'safety'
  | 'stopped'
  | 'live'
  | 'timeout'
  | 'meters-stale'
  | 'error'

export interface RingOutNotch {
  hz: number
  /** Negative, dB. */
  gainDb: number
  q: number
  /** The EQ band it sits in (1-based), once written. */
  band?: number
}

/** A ring or a safety stop, as a kept run lists it (the ring's frequency flattened). */
export type RingOutEvent =
  | {
      kind: 'ring'
      atDb: number
      hz: number
      notch: RingOutNotch
      deepened: boolean
    }
  | { kind: 'safety-stop'; atDb: number; levelDbfs: number }

/** The same, as a running run's progress has it (the ring's candidate whole). */
export type RingOutLiveEvent =
  | {
      kind: 'ring'
      atDb: number
      candidate: { hz: number }
      notch: RingOutNotch
      deepened: boolean
    }
  | { kind: 'safety-stop'; atDb: number; levelDbfs: number }

/** A peak the mic heard that wasn't the loop's. */
export interface RingOutNotRing {
  hz: number
  levelDb: number
  beforeDb: number
  why: 'hum' | 'already there' | 'not the loop'
}

export interface RingOutView {
  ringOutId: string
  state: 'running' | 'done' | 'undone' | 'interrupted'
  roomId: string
  /** The console it ran on. */
  mixer: MixerTag | null
  micChannel: number
  into: RingOutInto
  raise: RingOutRaise
  startedAt: string
  finishedAt: string | null
  undoneAt: string | null
  stoppedBecause?: RingOutStopReason
  startDb?: number
  firstRingDb?: number | null
  stableDb?: number
  finalDb?: number
  gainedDb?: number | null
  notches?: RingOutNotch[]
  events?: RingOutEvent[]
  notRings?: RingOutNotRing[]
  limits?: { startDb: number; maxDb: number; maxNotches: number }
}

export interface RingOutProgress {
  /** The gain now, dB. */
  levelDb: number
  step: {
    levelDb: number
    peakDbfs: number
    rings: { hz: number }[]
  } | null
  steps: number
  events: RingOutLiveEvent[]
}

/** ringout_status: none running, or the running one with its progress. */
export type RingOutStatus =
  | { running: false }
  | ({ running: true; progress: RingOutProgress } & RingOutView)

/** ringout_run with wait: false: the run as it starts. */
export type RingOutStarted = RingOutView & { progress: RingOutProgress }

/** ringout_undo's answer. */
export interface RingOutUndo {
  restored: number
  refused: unknown[]
  failed: unknown
}

/** What the setup step asks ringout_run for. */
export interface RingOutChoice {
  micChannel: number
  into: number | 'main'
  raise: RingOutRaise
  maxDb: number
  stopAtFirstRing: boolean
  finish: 'safe' | 'start'
  maxNotches: number
  maxLevelDbfs: number
}
