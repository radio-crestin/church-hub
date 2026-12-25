/** Ticks per quarter note; at the default 120 BPM a quarter note is 0.5 s. */
const DIVISION = 480

/** A MIDI variable-length quantity. */
function varLength(value: number): number[] {
  const bytes = [value & 0x7f]
  for (let rest = value >> 7; rest > 0; rest >>= 7) {
    bytes.unshift((rest & 0x7f) | 0x80)
  }
  return bytes
}

/** A note of the piano, then a rest, in seconds. */
interface Note {
  pitch: number
  seconds: number
  rest?: number
}

const ticksOf = (seconds: number) => Math.round(seconds * 2 * DIVISION)

/** A small Standard MIDI File (format 0, piano at 120 BPM) of these notes. */
function midiFile(notes: Note[], name = 'E2E'): Buffer {
  const events: number[] = [
    0x00,
    0xff,
    0x03,
    name.length,
    ...Buffer.from(name, 'ascii'),
    // Tempo: 500 000 µs per quarter note.
    0x00,
    0xff,
    0x51,
    0x03,
    0x07,
    0xa1,
    0x20,
    // Program change: acoustic grand piano.
    0x00,
    0xc0,
    0x00,
  ]
  let rest = 0
  for (const note of notes) {
    events.push(...varLength(ticksOf(rest)), 0x90, note.pitch, 0x64)
    events.push(...varLength(ticksOf(note.seconds)), 0x80, note.pitch, 0x40)
    rest = note.rest ?? 0
  }
  events.push(0x00, 0xff, 0x2f, 0x00)

  const header = Buffer.from([
    0x4d,
    0x54,
    0x68,
    0x64,
    0,
    0,
    0,
    6,
    0,
    0,
    0,
    1,
    DIVISION >> 8,
    DIVISION & 0xff,
  ])
  const trackLength = Buffer.alloc(4)
  trackLength.writeUInt32BE(events.length)
  return Buffer.concat([
    header,
    Buffer.from([0x4d, 0x54, 0x72, 0x6b]),
    trackLength,
    Buffer.from(events),
  ])
}

/**
 * A C-major scale up and down, half a second each note, for `seconds`. As a
 * `bass`, no melody in it says where the verses are.
 */
export function buildMidiFile(seconds: number, { bass = false } = {}): Buffer {
  const scale = [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62]
  return midiFile(
    Array.from({ length: seconds * 2 }, (_, i) => ({
      pitch: (scale[i % scale.length] as number) - (bass ? 24 : 0),
      seconds: 0.5,
    })),
  )
}

/** The length of one line of a hymn's tune. */
const NOTE_SECONDS = 0.2
const LINE_END_SECONDS = 0.4
const LINE_REST_SECONDS = 0.2
const LAST_NOTE_SECONDS = 1.2

/**
 * A hymn's tune as the church's files have it: one verse, then its refrain,
 * straight from the first note to a long last one. `lines` has the notes of
 * each line; the verse's lines rise, the refrain's (from `refrainFrom` on)
 * fall from higher up. A `name` of its own makes it a file no server has the
 * sound of yet.
 */
export function buildHymnFile(
  lines: number[],
  refrainFrom: number,
  name?: string,
): Buffer {
  const notes = lines.flatMap((count, line) =>
    Array.from({ length: count }, (_, i): Note => {
      const pitch = line < refrainFrom ? 60 + i + line : 76 - i - line
      return i < count - 1
        ? { pitch, seconds: NOTE_SECONDS }
        : { pitch, seconds: LINE_END_SECONDS, rest: LINE_REST_SECONDS }
    }),
  )
  const last = notes.at(-1) as Note
  return midiFile(
    [...notes.slice(0, -1), { pitch: last.pitch, seconds: LAST_NOTE_SECONDS }],
    name,
  )
}
