import type { MixParamValue, MixValue } from '../../types'
import type { MixChange } from '../types'

/**
 * Why a change wasn't undone: the parameter moved since (`changed_since`,
 * with what the console has now), it was undone already, it can't be
 * (skipped, or its value before wasn't known), it was made on another
 * console than the one connected now (`other_mixer`: pick that one first), or
 * on a virtual mixer removed since (`mixer_removed`: bring that one back
 * first), or undoing it removes a mixer and nobody said yes
 * (`removes_mixer`, with its name: ask, then `confirmRemoval`).
 */
export interface UndoRefusal {
  changeId: number
  reason:
    | 'changed_since'
    | 'already_undone'
    | 'not_undoable'
    | 'other_mixer'
    | 'mixer_removed'
    | 'removes_mixer'
  current?: MixParamValue
}

/** Who undoes: the person, and the agent when it is one over MCP. */
export interface UndoOptions {
  force: boolean
  userId: number | null
  agent?: string | null
  /** The person agreed: it may change what the headphones play and the solo loop, as `confirm` on osc_set_parameter. */
  confirmSoloLoop?: boolean
  /** The person agreed: undoing a mixer's adding removes it, with all it was set up with since. */
  confirmRemoval?: boolean
}

export interface UndoResult {
  /** The undo's own logged changes (source 'undo'). */
  undone: MixChange[]
  refused: UndoRefusal[]
  failed: { change: MixValue; error: string } | null
}
