/** The client's view of /api/proposals (server: service/proposals/types.ts). */

/** `withdrawn` only on a chat card: the lists leave those out. */
export type ProposalState =
  | 'waiting'
  | 'presented'
  | 'queued'
  | 'dismissed'
  | 'withdrawn'

export type ProposalOutcome = 'presented' | 'queued'

export interface SongProposalTarget {
  kind: 'song'
  songId: number
  /** 0-based, in the presented order (choruses repeated); null: from the start. */
  slideIndex: number | null
}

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

/** What a page sends: a passage's names are filled in by the server. */
export type ProposalTargetInput =
  | SongProposalTarget
  | Omit<BibleProposalTarget, 'translationAbbreviation' | 'bookName'>

export interface ProposalVerse {
  verseId: number
  chapter: number
  verse: number
  text: string
}

export interface ProposalRecord {
  id: string
  target: ProposalTarget
  /** The song's title or the passage's reference. */
  title: string
  /** The proposed slide's first line. */
  detail: string | null
  note: string | null
  proposedBy: { userId: number; name: string }
  state: ProposalState
  createdAt: number
  decidedAt: number | null
  decidedBy: string | null
}

/** What a chat card gets of a proposal: never the proposer's user id. */
export type ProposalCard = Omit<ProposalRecord, 'proposedBy' | 'decidedAt'>

export interface Proposal extends ProposalRecord {
  /** A passage's verses; empty for a song. */
  verses: ProposalVerse[]
}

/** What the propose dialog asks about: the target and how to name it. */
export interface ProposeRequest {
  target: ProposalTargetInput
  /** "Amazing grace", "Amazing grace · How sweet the sound", "Ioan 3:16". */
  label: string
  /** A verse's book and chapter length: the passage may run on to its end. */
  passage?: { bookName: string; lastVerse: number }
}

/** The longest note (the server's PROPOSAL_NOTE_MAX). */
export const PROPOSAL_NOTE_MAX = 140
