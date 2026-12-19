import type { StripTarget } from '../../types'
import type {
  RingOutEvent,
  RingOutLimits,
  RingOutResult,
  RingOutStep,
} from '../engine/types'

/** What is raised: the mic's send into the mix (its channel fader for the main), or the mix's own fader. */
export type RingOutRaise = 'send' | 'output'

export interface RingOutRequest {
  /** The mic's input channel. */
  micChannel: number
  /** The mix it is rung out into: a bus (a wedge) or the main. */
  into: StripTarget
  raise: RingOutRaise
  limits: Partial<Omit<RingOutLimits, 'startDb'>>
  /** The room the notes go to; the console's room when omitted. */
  roomId?: string
}

/** A ring-out as kept: running (no result yet) or done. */
export interface RingOutRecord {
  id: string
  consoleId: string | null
  consoleName: string
  roomId: string
  micChannel: number
  into: StripTarget
  raise: RingOutRaise
  /** Its writes' change set: one Undo takes them all back. */
  groupId: string
  /** The console backup taken before it. */
  backupId: number | null
  by: { userId: number | null; agent: string | null }
  result: RingOutResult | null
  /** Unix time in ms. */
  startedAt: number
  finishedAt: number | null
  undoneAt: number | null
}

/** A running ring-out as the panel follows it. */
export interface RingOutProgress {
  /** The gain now, dB. */
  levelDb: number
  /** The last step heard. */
  step: RingOutStep | null
  steps: number
  events: RingOutEvent[]
}
