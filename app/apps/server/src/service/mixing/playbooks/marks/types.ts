/** A step marked on a day: done or skipped, by an agent or a person. */
export interface PlaybookMark {
  day: string
  playbookId: string
  step: number
  state: 'done' | 'skipped'
  /** The agent's display name; null for a person. */
  byAgent: string | null
  byUserId: number | null
  note: string | null
  /** Ms. */
  markedAt: number
}
