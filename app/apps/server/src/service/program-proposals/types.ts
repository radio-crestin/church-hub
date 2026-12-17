import type { ProposalTarget } from '../proposals'

/**
 * - waiting: sent, no worship team lead or admin has answered yet.
 * - approved: applied to the program.
 * - rejected: discarded, with the approver's reason if they gave one.
 * - withdrawn: its proposer took it back while it waited.
 */
export type ProgramProposalState =
  | 'waiting'
  | 'approved'
  | 'rejected'
  | 'withdrawn'

/** A song or a passage, as a proposal names it (slideIndex unused). */
export type ProgramItemTarget = ProposalTarget

/** Add a song or a passage after an item, or at the end (`afterItemId` null). */
export interface AddItemChange {
  kind: 'add'
  item: ProgramItemTarget
  /** The song's title or the passage's reference. */
  title: string
  afterItemId: number | null
  afterTitle: string | null
}

/** Take an item out of the program. */
export interface RemoveItemChange {
  kind: 'remove'
  itemId: number
  title: string
}

/** Move an item after another, or to the start (`afterItemId` null). */
export interface MoveItemChange {
  kind: 'move'
  itemId: number
  title: string
  afterItemId: number | null
  afterTitle: string | null
}

/** Put another song or passage in an item's place. */
export interface ReplaceItemChange {
  kind: 'replace'
  itemId: number
  title: string
  item: ProgramItemTarget
  newTitle: string
}

/** Change the key of a song item's song (its key line). */
export interface KeyChange {
  kind: 'key'
  itemId: number
  songId: number
  title: string
  fromKey: string | null
  keyLine: string
}

export type ProgramChange =
  | AddItemChange
  | RemoveItemChange
  | MoveItemChange
  | ReplaceItemChange
  | KeyChange

/** One proposed change to a program, as stored. */
export interface ProgramProposal {
  id: string
  scheduleId: number
  /** The program's title now, for lists and chat cards. */
  scheduleTitle: string
  change: ProgramChange
  /** The proposer's short note for the lead. */
  note: string | null
  proposedBy: { userId: number; name: string }
  state: ProgramProposalState
  /** Why it was rejected, when the approver said. */
  reason: string | null
  createdAt: number
  decidedAt: number | null
  decidedBy: string | null
}

/** What a chat card shows (its sender is the proposer). */
export type ProgramProposalCard = Omit<ProgramProposal, 'proposedBy'>

/** A program proposal lives 30 days, answered or not. */
export const PROGRAM_PROPOSAL_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000

/** The longest key line, as the song editor takes it. */
export const KEY_LINE_MAX = 200

/** The longest reason for a rejection. */
export const REJECT_REASON_MAX = 280
