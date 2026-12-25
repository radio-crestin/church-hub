import type { TimedSlide, VerseTiming } from '../verse-timing'

/** The audio of a MIDI file, with its tune played as often as the song needs. */
export interface MidiAudio {
  hash: string
  repeats: number
  /** Its length; shorter than the repeats when the last one stops early. */
  seconds: number
}

/** What the MIDI worker does, off the server's main thread. */
export type MidiJob =
  | {
      type: 'render'
      midiPath: string
      soundFontPath: string
      outPath: string
      repeats: number
      seconds: number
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
