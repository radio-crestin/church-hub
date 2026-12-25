import type { ScheduleItemMidi } from './types'
import type { MidiAudio } from '../midi-audio'

/** The audio an item's MIDI file plays. */
export function midiAudioOf(midi: ScheduleItemMidi): MidiAudio {
  return {
    hash: midi.hash,
    repeats: midi.repeats,
    seconds: midi.durationSeconds,
  }
}
