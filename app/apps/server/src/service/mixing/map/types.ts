import type { MixerTag } from '../mixers/types'
import type { ProposalStatus } from '../proposals/types'
import type { MixTarget, MixValue } from '../types'

/** One control an agent is about to touch: a strip's parameter, or the whole strip. */
export interface MappedControl {
  /** The target's key: `channel:3`, `send:1:5`, `main`. */
  key: string
  target: MixTarget
  /** `level`, `on`, `eq/2/g`…; null: the strip as a whole. */
  param: string | null
}

/** What Map mode keeps of a highlight: what it outlines, and the proposal it shows, if any. */
export interface StoredHighlight {
  id: string
  agent: string | null
  reason: string
  /** The mixer it acts on: the connected console (Map mode outlines console controls); null with none chosen. */
  target: MixerTag | null
  controls: MappedControl[]
  /** The saved proposal its values are (applied or dismissed like any other); null when it only shows controls. */
  proposalId: string | null
  playbookId: string | null
  step: number | null
  at: number
}

/**
 * What an agent (or a playbook step) highlights before it acts: the person
 * sees the controls outlined, and, when it proposes values, applies or
 * dismisses its proposal. One at a time; a new one replaces the last.
 */
export interface MapHighlight extends StoredHighlight {
  /** The values its proposal holds; empty when it only shows what it will touch. */
  changes: MixValue[]
  /** `showing` (no values), else its proposal's: `pending`, then `applied` or `dismissed`. */
  status: 'showing' | ProposalStatus
  /** The change group an applied proposal wrote (undo it as one). */
  groupId: string | null
  /** How many of its values the safety rules held back when applied (they show in Changes). */
  skipped: number
}
