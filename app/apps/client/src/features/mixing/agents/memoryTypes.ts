/** Whose memory: the agents' (one, shared), the chosen console's, or the room's (server: service/mixing/memory/types.ts). */
export type MemoryScope = 'agent' | 'device' | 'room'

/** The row sections, in their order: Pinned first. */
export type MemoryRowSection = 'pinned' | 'observations' | 'history'

/** One row: "- YYYY-MM-DD · topic · text (author)". */
export interface MemoryRow {
  id: number
  section: MemoryRowSection
  /** YYYY-MM-DD */
  date: string
  topic: string
  text: string
  author: 'agent' | 'user'
  /** The agent's name, for an agent's row. */
  agent: string | null
  /** YYYY-MM-DD: a person rewrote this agent's row then. */
  editedOn: string | null
  line: string
}

/** A summary section ("The mixer", "Layout", "The room"): from the data, or a person's text. */
export interface MemorySummary {
  heading: string
  kind: 'generated' | 'edited'
  text: string
  editedOn: string | null
  /** An edited section whose data changed since. */
  stale: boolean
}

/** A memory as the *_get tools return it. */
export interface MemoryView {
  scope: MemoryScope
  key: string
  rows: MemoryRow[]
  summaries: MemorySummary[]
}

/** What a person does to one row (memory_change_row). */
export type MemoryRowAction =
  | 'edit'
  | 'delete'
  | 'pin'
  | 'unpin'
  | 'history'
  | 'restore'
