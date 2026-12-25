import type { PlayedPart, TimedSlide, VerseTiming } from '../verse-timing'

/** The audio of a MIDI file: the parts of it that play, one after another. */
export interface MidiAudio {
  hash: string
  parts: PlayedPart[]
  /** Its length, without the ringing of its last chord. */
  seconds: number
}

/** What the MIDI worker does, off the server's main thread. */
export type MidiJob =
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

export interface MidiJobResults {
  render: null
  'find-verse-times': VerseTiming | null
}

export interface MidiWorkerRequest {
  id: number
  job: MidiJob
}

export type MidiWorkerAnswer =
  | { id: number; result: MidiJobResults[MidiJob['type']] }
  | { id: number; error: string }
