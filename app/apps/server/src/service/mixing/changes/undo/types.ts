import type { MixParamValue, MixValue } from '../../types'
import type { MixChange } from '../types'

/**
 * Why a change wasn't undone: the parameter moved since (`changed_since`,
 * with what the console has now), it was undone already, or it can't be
 * (skipped, or its value before wasn't known).
 */
export interface UndoRefusal {
  changeId: number
  reason: 'changed_since' | 'already_undone' | 'not_undoable'
  current?: MixParamValue
}

/** Who undoes: the person, and the agent when it is one over MCP. */
export interface UndoOptions {
  force: boolean
  userId: number | null
  agent?: string | null
}

export interface UndoResult {
  /** The undo's own logged changes (source 'undo'). */
  undone: MixChange[]
  refused: UndoRefusal[]
  failed: { change: MixValue; error: string } | null
}
