/** The client's view of the program proposals (server: service/program-proposals/types.ts). */
import type {
  ProposalTarget,
  ProposalTargetInput,
} from '~/features/proposals/types'

export type ProgramProposalState =
  | 'waiting'
  | 'approved'
  | 'rejected'
  | 'withdrawn'

export interface AddItemChange {
  kind: 'add'
  item: ProposalTarget
  title: string
  /** Null: at the end. */
  afterItemId: number | null
  afterTitle: string | null
}

export interface RemoveItemChange {
  kind: 'remove'
  itemId: number
  title: string
}

export interface MoveItemChange {
  kind: 'move'
  itemId: number
  title: string
  /** Null: to the start. */
  afterItemId: number | null
  afterTitle: string | null
}

export interface ReplaceItemChange {
  kind: 'replace'
  itemId: number
  title: string
  item: ProposalTarget
  newTitle: string
}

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

/**
 * What a page sends: the change with the titles it shows in the dialog (the
 * server names them again); a passage's names are filled in by the server.
 */
export type ProgramChangeInput =
  | (Omit<AddItemChange, 'item'> & { item: ProposalTargetInput })
  | RemoveItemChange
  | MoveItemChange
  | (Omit<ReplaceItemChange, 'item'> & { item: ProposalTargetInput })
  | KeyChange

export interface ProgramProposal {
  id: string
  scheduleId: number
  scheduleTitle: string
  change: ProgramChange
  note: string | null
  proposedBy: { userId: number; name: string }
  state: ProgramProposalState
  reason: string | null
  createdAt: number
  decidedAt: number | null
  decidedBy: string | null
}

/** A chat card's proposal: never the proposer's user id. */
export type ProgramProposalCard = Omit<ProgramProposal, 'proposedBy'>

export const PROGRAM_PROPOSAL_NOTE_MAX = 140
export const REJECT_REASON_MAX = 280
