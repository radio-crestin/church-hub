/**
 * - waiting: sent, nobody in the control room has answered yet.
 * - presented: the operator put it on the screens.
 * - queued: the operator added it to the program the control room runs.
 * - dismissed: the operator passed on it.
 * - withdrawn: its proposer took it back while it waited (only its chat
 *   card still shows it).
 */
export type ProposalState =
  | 'waiting'
  | 'presented'
  | 'queued'
  | 'dismissed'
  | 'withdrawn'

/** How the operator took a proposal up. */
export type ProposalOutcome = 'presented' | 'queued'

export const PROPOSAL_OUTCOMES: readonly ProposalOutcome[] = [
  'presented',
  'queued',
]

/** A song, from its first slide (`slideIndex` null) or from one of them. */
export interface SongProposalTarget {
  kind: 'song'
  songId: number
  /** 0-based, in the presented order (choruses repeated). */
  slideIndex: number | null
}

/** A verse or a passage of one translation. */
export interface BibleProposalTarget {
  kind: 'bible'
  translationId: number
  translationAbbreviation: string
  bookCode: string
  bookName: string
  startChapter: number
  startVerse: number
  endChapter: number
  endVerse: number
}

export type ProposalTarget = SongProposalTarget | BibleProposalTarget

/** A passage's verse, as the operator presents it. */
export interface ProposalVerse {
  verseId: number
  chapter: number
  verse: number
  text: string
}

/** One proposal, as stored. */
export interface ProposalRecord {
  id: string
  target: ProposalTarget
  /** The song's title or the passage's reference, as it was proposed. */
  title: string
  /** The proposed slide's first line, for a song slide. */
  detail: string | null
  /** The proposer's short note ("after the sermon"). */
  note: string | null
  proposedBy: { userId: number; name: string }
  state: ProposalState
  createdAt: number
  decidedAt: number | null
  /** The operator who answered it. */
  decidedBy: string | null
}

/** What a chat card shows of a proposal (its sender is the proposer). */
export type ProposalCard = Omit<ProposalRecord, 'proposedBy' | 'decidedAt'>

/** A proposal as the API gives it: a passage's verses with it. */
export interface Proposal extends ProposalRecord {
  verses: ProposalVerse[]
}

/** A proposal lives one service day: after this, it is gone. */
export const PROPOSAL_LIFETIME_MS = 12 * 60 * 60 * 1000

/** The longest note. */
export const PROPOSAL_NOTE_MAX = 140

/** The longest passage one proposal holds. */
export const PROPOSAL_MAX_VERSES = 50

/** Proposals one person may send in `PROPOSAL_RATE_WINDOW_MS`. */
export const PROPOSAL_RATE_LIMIT = 10
export const PROPOSAL_RATE_WINDOW_MS = 10 * 60 * 1000
