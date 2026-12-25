import { alignSlides, haveSameShape } from './alignSlides'
import { countSyllables, isEnglish } from './countSyllables'
import { findSungWords } from './findSungWords'
import { melodyOf } from './melodyOf'
import { BIS_READINGS, type BisReading, hasBis, sungLines } from './sungLines'
import type {
  MidiMusic,
  MidiNote,
  MidiVoice,
  TimedSlide,
  VerseTiming,
} from './types'

/** A tune sung by a voice sits above the bass. */
const LOWEST_AVERAGE_PITCH = 50
const MELODY_NAME = /melod|vocal|voice|lead|sing|words|solist|voce/i
/** Notes per syllable of a tune that fits the slides it is laid on. */
const FEWEST_NOTES = 0.7
const MOST_NOTES = 1.45
/** Longer than this is an arrangement of the whole song, never repeated. */
const LONGEST_TUNE_SECONDS = 120
/** A whole arrangement: a voice may rest a while, or play the interludes. */
const FEWEST_NOTES_WHOLE = 0.55
const MOST_NOTES_WHOLE = 6
const SPARE_NOTES_WHOLE = 200

interface Candidate {
  /** How many of the song's first slides the file plays. */
  slideCount: number
  startNotes: number[]
  notes: MidiNote[]
  cost: number
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)

/** Whether slides `count` and on are sung as the first ones are, again. */
function comesAgain(slides: readonly number[][], count: number): boolean {
  return slides.every((lines, i) => {
    if (i < count) return true
    const first = slides[i % count] as number[]
    if (haveSameShape(first, lines)) return true
    // Broken into lines another way, but as long.
    return Math.abs(sum(first) - sum(lines)) <= 0.25 * sum(first)
  })
}

/** The best way to lay the song's first `count` slides on one voice. */
function layOn(
  voice: MidiVoice,
  notes: MidiNote[],
  slides: readonly number[][],
  slideCount: number,
  fileSeconds: number,
): Candidate | null {
  const played = slides.slice(0, slideCount)
  const syllables = sum(played.map(sum))
  const perSyllable = notes.length / syllables
  const isWhole = slideCount === slides.length
  const fits = isWhole
    ? perSyllable >= FEWEST_NOTES_WHOLE &&
      notes.length <= syllables * MOST_NOTES_WHOLE + SPARE_NOTES_WHOLE
    : perSyllable >= FEWEST_NOTES &&
      perSyllable <= MOST_NOTES &&
      fileSeconds <= LONGEST_TUNE_SECONDS &&
      comesAgain(slides, slideCount)
  if (!fits) return null
  const alignment = alignSlides(notes, played)
  if (!alignment) return null
  const missing = Math.max(0, syllables * 0.9 - notes.length) / syllables
  return {
    slideCount,
    notes,
    startNotes: alignment.startNotes,
    cost:
      alignment.cost +
      missing * 2 -
      (MELODY_NAME.test(voice.name) ? 1 : 0) +
      Math.abs(Math.log2(perSyllable)) * (isWhole ? 0.3 : 1),
  }
}

/** The file played enough times for every slide; it stops after the last. */
function repeatFor(
  starts: number[],
  slideCount: number,
  fileSeconds: number,
): VerseTiming {
  const perPass = starts.length
  const repeats = Math.ceil(slideCount / perPass)
  const inLastPass = slideCount - (repeats - 1) * perPass
  const lastPass =
    inLastPass === perPass ? fileSeconds : (starts[inLastPass] as number)
  return {
    repeats,
    seconds: (repeats - 1) * fileSeconds + lastPass,
    times: Array.from(
      { length: slideCount },
      (_, i) =>
        Math.floor(i / perPass) * fileSeconds +
        // A verse shows from the start of its pass, over its intro too.
        (i % perPass === 0 ? 0 : (starts[i % perPass] as number)),
    ),
  }
}

/** The same number of slides for each pass, split by how much is sung on each. */
function splitBySyllables(
  slides: readonly number[][],
  fileSeconds: number,
  repeats: number,
): VerseTiming {
  const perPass = Math.ceil(slides.length / repeats)
  const syllables = slides.slice(0, perPass).map(sum)
  const total = Math.max(1, sum(syllables))
  const starts = syllables.map(
    (_, i) => (sum(syllables.slice(0, i)) / total) * fileSeconds,
  )
  return repeatFor(starts, slides.length, fileSeconds)
}

/**
 * Finds when each slide of a song starts in its MIDI file: from the words the
 * file carries if it does, else by laying the slides' lines on its melody,
 * about one note a syllable. Hymn files mostly play one verse: the tune then
 * repeats for the others. `repeats` tells how often it does, when a person
 * chose that. Null when the notes don't fit the song (`repeats` set: split by
 * the length of the slides instead).
 */
export function findVerseTimes(
  music: MidiMusic,
  slides: readonly TimedSlide[],
  repeats: number | null = null,
): VerseTiming | null {
  if (slides.length === 0) return null
  const sung = repeats === null ? findSungWords(music, slides) : null
  if (sung) return repeatFor(sung, slides.length, music.duration)

  const english = isEnglish(slides.map((slide) => slide.text).join('\n'))
  const syllablesOf = (reading: BisReading) =>
    slides.map((slide) => {
      const lines = sungLines(slide.text, reading)
      return lines.length > 0
        ? lines.map((line) => countSyllables(line, english))
        : [1]
    })
  const readings = slides.some((slide) => hasBis(slide.text))
    ? BIS_READINGS
    : BIS_READINGS.slice(0, 1)
  const slideCounts =
    repeats === null
      ? slides.map((_, i) => i + 1)
      : [Math.ceil(slides.length / repeats)]

  let best: Candidate | null = null
  for (const voice of music.voices) {
    const pitch = sum(voice.notes.map((n) => n.pitch)) / voice.notes.length
    if (pitch < LOWEST_AVERAGE_PITCH) continue
    const notes = melodyOf(voice.notes)
    for (const reading of readings) {
      const syllables = syllablesOf(reading)
      for (const slideCount of slideCounts) {
        const candidate = layOn(
          voice,
          notes,
          syllables,
          slideCount,
          music.duration,
        )
        if (candidate && (!best || candidate.cost < best.cost)) best = candidate
      }
    }
  }
  if (!best) {
    return repeats === null
      ? null
      : splitBySyllables(syllablesOf('all'), music.duration, repeats)
  }
  const { notes, startNotes } = best
  return repeatFor(
    startNotes.map((note) => (notes[note] as MidiNote).start),
    slides.length,
    music.duration,
  )
}
