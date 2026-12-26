/** One note of a MIDI file, in seconds from its start. */
export interface MidiNote {
  start: number
  end: number
  pitch: number
}

/** The notes one channel of one track plays (drums left out). */
export interface MidiVoice {
  name: string
  notes: MidiNote[]
}

/** A piece of the words a karaoke MIDI file carries, when it is sung. */
export interface MidiLyric {
  start: number
  text: string
}

/** How long a beat lasts from a second of the file on. */
export interface MidiTempo {
  start: number
  beatSeconds: number
}

export interface MidiMusic {
  /** Its length in seconds. */
  duration: number
  /** At least one, rising from 0. */
  tempos: MidiTempo[]
  voices: MidiVoice[]
  lyrics: MidiLyric[]
}

/** A slide of the song as projected, with the text it shows. */
export interface TimedSlide {
  label: string | null
  text: string
}

/** A part of a file, from one second of it to another, and when it plays. */
export interface PlayedPart {
  at: number
  from: number
  to: number
}

/**
 * When each slide of a song starts in its MIDI file. A tune shorter than the
 * song plays in several parts, one after another: the whole of it for each
 * verse, or only its refrain where only that comes next.
 */
export interface VerseTiming {
  parts: PlayedPart[]
  /** The length of the music, all its parts played. */
  seconds: number
  /** One per slide, rising, the first at 0. */
  times: number[]
}
