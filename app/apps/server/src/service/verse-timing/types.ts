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

export interface MidiMusic {
  /** Its length in seconds. */
  duration: number
  voices: MidiVoice[]
  lyrics: MidiLyric[]
}

/** A slide of the song as projected, with the text it shows. */
export interface TimedSlide {
  label: string | null
  text: string
}

/**
 * When each slide of a song starts in its MIDI file. A tune that plays fewer
 * verses than the song has repeats (`repeats` times in all), and the times
 * go on over the repeats.
 */
export interface VerseTiming {
  repeats: number
  /** The length of the music with its repeats. */
  seconds: number
  /** One per slide, rising, the first at 0. */
  times: number[]
}
