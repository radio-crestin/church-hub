import type { MidiAudio } from './types'

/** A MIDI file's audio with the file played once, as it is. */
export function wholeFile(hash: string, seconds: number): MidiAudio {
  return { hash, parts: [{ at: 0, from: 0, to: seconds }], seconds }
}
