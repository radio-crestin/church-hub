/** Whose memory: the agent's own (one, shared), a console's, or a room's. */
export type MemoryScope = 'agent' | 'device' | 'room'

/** One memory: its scope and key (the console's saved id, the room's id; 'agent' for the agent's). */
export interface MemoryTarget {
  scope: MemoryScope
  key: string
}

/** The row sections, in their order. */
export type RowSection = 'pinned' | 'observations' | 'history'

/** One row: "- YYYY-MM-DD · topic · text (author)". */
export interface MemoryRow {
  id: number
  section: RowSection
  /** Its place in the memory, oldest first. */
  position: number
  /** YYYY-MM-DD */
  date: string
  topic: string
  text: string
  author: 'agent' | 'user'
  /** The agent's name, for an agent's row. */
  agent: string | null
  /** YYYY-MM-DD: a person rewrote this agent's row then. */
  editedOn: string | null
  /** The row as the markdown shows it: what `row` addresses it by. */
  line: string
  createdAt: number
  updatedAt: number
}

/** A row to save: a new one without its id. */
export type RowInput = Omit<
  MemoryRow,
  'id' | 'line' | 'createdAt' | 'updatedAt'
> & {
  id?: number
}

/** What people wrote besides rows: their text over a summary section, their notes under it, or a section of their own. */
export interface StoredSection {
  heading: string
  kind: 'summary' | 'written'
  /** A summary's text when a person edited it (null: the data's); a written section's body. */
  text: string | null
  notes: string
  editedOn: string | null
  dataHash: string | null
  position: number
}

/** A summary section as it shows now. */
export interface MemorySummary {
  heading: string
  /** generated: from the data; edited: a person's text, kept until memory_reset_section. */
  kind: 'generated' | 'edited'
  text: string
  notes: string
  editedOn: string | null
  /** An edited section whose data changed since. */
  stale: boolean
}

/** A generated section: its heading and the data's text. */
export interface GeneratedSection {
  heading: string
  body: string
}

/** Where a memory comes from: what its header says and its summary sections, read fresh. */
export interface MemorySource {
  target: MemoryTarget
  title: string
  what: string
  when: string
  /** The tool that reads it (agent_memory_get) and what to call it in a notice. */
  getTool: string
  label: string
  sections: () => GeneratedSection[]
}

/** A memory as the *_get tools return it. */
export interface MemoryView {
  scope: MemoryScope
  key: string
  /** The markdown, as AI Mixing's MEMORY.md. */
  content: string
  rows: MemoryRow[]
  summaries: MemorySummary[]
}

/** Who wrote a row. */
export interface RowAuthor {
  author: 'agent' | 'user'
  agent: string | null
}
