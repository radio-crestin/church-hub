import type { MixerTag } from '../mixers/types'
import type { MixValue } from '../types'

/** `pending` until a person applies or dismisses it. */
export type ProposalStatus = 'pending' | 'applied' | 'dismissed'

/**
 * Mix changes an agent proposes for one mixer, kept until a person applies
 * or dismisses them: what a proposals-only session (the person approves each change) does instead of writing.
 */
export interface MixProposal {
  id: string
  /** The agent that proposed it ("Claude Code"). */
  agent: string | null
  /** The Church Hub session it came from (its terminal id); null from an agent outside one. */
  sessionId: string | null
  reason: string
  /** What it measured or heard that led to it, in plain words; null when not given. */
  evidence: string | null
  /** The mixer it is for (CH-324's model): its name is read again each time (null once a console is forgotten). */
  target: MixerTag
  changes: MixValue[]
  status: ProposalStatus
  /** The change group an applied proposal wrote: undone as one in Changes. */
  groupId: string | null
  /** The console backup taken just before it was applied. */
  snapshotId: number | null
  /** How many of its values the safety rules held back when applied (they show in Changes). */
  skipped: number
  playbookId: string | null
  step: number | null
  /** Unix ms. */
  createdAt: number
  decidedAt: number | null
  /** The person who applied or dismissed it. */
  decidedBy: number | null
}
