import type { MixerKind } from '../../mixers/types'
import type { PlaybookCheck } from '../checks/types'
import type { PlaybookCadence, RunProgress } from '../types'

/**
 * Where a step stands: Church Hub sees it done (verified), someone marked it
 * done or skipped, it was marked done but its check now fails (recheck), or
 * it is still to do.
 */
export type StepState = 'verified' | 'done' | 'skipped' | 'recheck' | 'todo'

export interface StepStatus {
  number: number
  title: string
  state: StepState
  mixer: MixerKind | null
  /** The step's check as read now; null when it has none. */
  check: PlaybookCheck | null
  /** Who marked it ("Codex", or null for a person) and when (ms); null when unmarked. */
  mark: { byAgent: string | null; at: number; note: string | null } | null
}

/** A playbook's steps as they stand for its day, with the run in it now. */
export interface PlaybookStatus {
  id: string
  title: string
  cadence: PlaybookCadence
  /** The day its marks belong to (YYYY-MM-DD, or "once"). */
  day: string
  steps: StepStatus[]
  /** Steps verified, done or skipped. */
  doneCount: number
  /** The newest run still going (running or waiting for the user); null when none. */
  run: RunProgress | null
}
