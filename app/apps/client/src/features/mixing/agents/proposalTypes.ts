import type { MixerTag, MixValue } from '../types'

/** `pending` until a person applies or dismisses it. */
export type ProposalStatus = 'pending' | 'applied' | 'dismissed'

/** Mix changes an agent proposes for one mixer (server: service/mixing/proposals/types.ts). */
export interface MixProposal {
  id: string
  agent: string | null
  sessionId: string | null
  reason: string
  /** What it measured or heard that led to it; null when not given. */
  evidence: string | null
  /** The mixer it is for. */
  target: MixerTag
  changes: MixValue[]
  status: ProposalStatus
  /** The change group an applied proposal wrote: undone as one in Changes. */
  groupId: string | null
  snapshotId: number | null
  /** How many of its values the safety rules held back when applied. */
  skipped: number
  playbookId: string | null
  step: number | null
  createdAt: number
  decidedAt: number | null
  decidedBy: number | null
}

/** What Apply all did: those applied, and those left pending with why. */
export interface ApplyAllResult {
  applied: MixProposal[]
  left: { id: string; reason: string }[]
}
