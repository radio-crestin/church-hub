import type { AudioFormat } from '~/features/music/types'

/** The song a music file plays, as people see it. */
export interface LinkedSong {
  id: number
  title: string
}

/** Why Church Hub thinks a file plays a song. */
export type SuggestionReason = 'number' | 'title'

/** A song a file may play, until a person confirms or refuses it. */
export interface SongSuggestion {
  fileId: number
  song: LinkedSong
  reason: SuggestionReason
}

/** A music file of a song; only suggested while `suggestedBy` is set. */
export interface SongMusicFile {
  fileId: number
  filename: string
  format: AudioFormat
  durationSeconds: number | null
  timing: MusicTiming | null
  suggestedBy: SuggestionReason | null
}

/** A part of a file, from one second of it to another, and when it plays. */
export interface PlayedPart {
  at: number
  from: number
  to: number
}

/** When each slide of a file's song shows while it plays. */
export interface MusicTiming {
  /** Set by ear, found from the file's notes, or split evenly. */
  source: 'ear' | 'found' | 'even'
  /** What plays of the file, in order; only a MIDI file's tune can repeat. */
  parts: PlayedPart[]
  /** The length of the music, all its parts played. */
  seconds: number
  /** The second each slide starts at. */
  times: number[]
}

/** The slides of a file's song (choruses repeated) and when each shows. */
export interface FileTiming {
  slides: { label: string | null; text: string }[]
  timing: MusicTiming | null
}

/** The player's song on the screens, its slides following the music. */
export interface SongShowState {
  showing: boolean
  /** The song on the screens; null between songs (a track without one). */
  song: LinkedSong | null
  slideIndex: number
  slideCount: number
  /** A person changed the slide: it stays while the music goes on. */
  byHand: boolean
}
