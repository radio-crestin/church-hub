import type { AudioFormat } from '../music/types'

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

/** A music file of a song, for the song's page and its presentations. */
export interface SongMusicFile {
  fileId: number
  filename: string
  format: AudioFormat
  /** The file's own length. */
  durationSeconds: number | null
  /** Null for a suggested file, or one whose music can't be timed. */
  timing: MusicTiming | null
  /** Set on a file only suggested for the song. */
  suggestedBy: SuggestionReason | null
}

/** Where the slides' times come from. */
export type TimingSource =
  /** Set by a person, by ear. */
  | 'ear'
  /** Found from the file's notes. */
  | 'found'
  /** Split evenly: nothing in the file tells more. */
  | 'even'

/** When each slide of a file's song shows while it plays. */
export interface MusicTiming {
  source: TimingSource
  /** How many times the tune plays; only a MIDI file's can repeat. */
  repeats: number
  /** The length of the music with its repeats. */
  seconds: number
  /** The second each slide starts at. */
  times: number[]
}
