import type { MidiNote } from './types'

/** Notes starting this close together are one chord. */
const CHORD_SECONDS = 0.04
/** A note this far below a held one is accompaniment, not the tune. */
const UNDER_SEMITONES = 4
const HELD_SECONDS = 0.08

/** The tune a voice plays: the top note of each chord. */
export function melodyOf(notes: readonly MidiNote[]): MidiNote[] {
  const byStart = [...notes].sort(
    (a, b) => a.start - b.start || b.pitch - a.pitch,
  )
  const melody: MidiNote[] = []
  for (const note of byStart) {
    const last = melody.at(-1)
    if (last && note.start - last.start < CHORD_SECONDS) {
      if (note.pitch > last.pitch) {
        last.pitch = note.pitch
        last.end = note.end
      }
      continue
    }
    const isUnder =
      last !== undefined &&
      note.pitch < last.pitch - UNDER_SEMITONES &&
      last.end > note.start + HELD_SECONDS
    if (!isUnder) melody.push({ ...note })
  }
  return melody
}
