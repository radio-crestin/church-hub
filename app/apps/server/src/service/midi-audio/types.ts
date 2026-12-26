import type { PlayedPart, TimedSlide, VerseTiming } from '../verse-timing'

/** The audio of a MIDI file: the parts of it that play, one after another. */
export interface MidiAudio {
  hash: string
  parts: PlayedPart[]
  /** Its length, without the ringing of its last chord. */
  seconds: number
}

/** What the MIDI helper does (midiJob). */
export type MidiTask =
  | {
      type: 'render'
      midiPath: string
      soundFontPath: string
      outPath: string
      parts: PlayedPart[]
    }
  | {
      type: 'find-verse-times'
      midiPath: string
      slides: TimedSlide[]
      repeats: number | null
    }

export interface MidiTaskResults {
  render: null
  'find-verse-times': VerseTiming | null
}
