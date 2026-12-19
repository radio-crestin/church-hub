/** heard: how it sounds; wanted: how it should sound; changed: what was set and why. */
export const NOTE_KINDS = ['heard', 'wanted', 'changed'] as const

export type NoteKind = (typeof NOTE_KINDS)[number]

/** A sound note: on a strip, a song or a moment, by a person or an agent. */
export interface SoundNote {
  id: string
  kind: NoteKind
  text: string
  /** For a change: why. */
  why: string | null
  /** The service or rehearsal: "Sunday service", "rehearsal 14 Oct". */
  event: string | null
  author: 'agent' | 'user'
  /** The agent's name, for an agent's note. */
  agent: string | null
  /** The moment it is about (unix ms), and the same as an ISO date-time. */
  at: number
  date: string
  /** A strip's key: `channel:3`, `bus:1`, `main`. */
  strip: string | null
  /** A Church Hub song. */
  songId: number | null
  performerId: string | null
  bandId: string | null
  /** A band's sound-only song (with bandId). */
  bandSongId: string | null
  roomId: string | null
  createdAt: number
  editedAt: number | null
}

/** Which notes: every filter given must match. Oldest first, the newest `limit`. */
export interface NoteQuery {
  strip?: string
  songId?: number
  performerId?: string
  bandId?: string
  bandSongId?: string
  roomId?: string
  /** From and to this moment (unix ms), both included. */
  from?: number
  to?: number
  limit?: number
}

/** A new note, as a tool or the app gives it. */
export interface NoteInput {
  kind: NoteKind
  text: string
  why?: string
  event?: string
  /** The moment it is about, unix ms (or `date`, ISO); now when left out. */
  at?: number
  date?: string
  strip?: string
  songId?: number
  performerId?: string
  bandId?: string
  bandSongId?: string
  roomId?: string
}

/** What a note's change may set; null clears why or event. */
export interface NotePatch {
  text?: string
  kind?: NoteKind
  why?: string | null
  event?: string | null
}
