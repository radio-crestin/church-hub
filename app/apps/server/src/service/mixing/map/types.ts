import type { MixerTag } from '../mixers/types'
import type { MixTarget, MixValue } from '../types'

/** One control an agent is about to touch: a strip's parameter, or the whole strip. */
export interface MappedControl {
  /** The target's key: `channel:3`, `send:1:5`, `main`. */
  key: string
  target: MixTarget
  /** `level`, `on`, `eq/2/g`…; null: the strip as a whole. */
  param: string | null
}

/**
 * What an agent (or a playbook step) highlights before it acts: the person
 * sees the controls outlined, and, when it proposes values, applies or
 * dismisses them. One at a time; a new one replaces the last.
 */
export interface MapHighlight {
  id: string
  agent: string | null
  reason: string
  /** The mixer it acts on: the connected console (Map mode outlines console controls); null with none chosen. */
  target: MixerTag | null
  controls: MappedControl[]
  /** The values it proposes; empty when it only shows what it will touch. */
  changes: MixValue[]
  playbookId: string | null
  step: number | null
  /** `showing` (no values), `pending` (values waiting for the person), then `applied` or `dismissed`. */
  status: 'showing' | 'pending' | 'applied' | 'dismissed'
  /** The change group an applied proposal wrote (undo it as one). */
  groupId: string | null
  /** How many of its values the safety rules held back when applied (they show in Changes). */
  skipped: number
  at: number
}
