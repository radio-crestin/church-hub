/** heard: how it sounds; wanted: how it should sound; changed: what was set and why. */
export type NoteKind = 'heard' | 'wanted' | 'changed'

/** A sound note: on a strip, a song or a moment, by a person or an agent (server: service/mixing/notes/types.ts). */
export interface SoundNote {
  id: string
  kind: NoteKind
  text: string
  /** For a change: why. */
  why: string | null
  /** The service or rehearsal. */
  event: string | null
  author: 'agent' | 'user'
  /** The agent's name, for an agent's note. */
  agent: string | null
  /** The moment it is about (unix ms). */
  at: number
  /** A strip's key: `channel:3`, `bus:1`, `main`. */
  strip: string | null
  createdAt: number
  editedAt: number | null
}
