import { alignSlides } from './alignSlides'
import { countSyllables, isEnglish } from './countSyllables'
import { findRefrains } from './findRefrains'
import { findSungWords } from './findSungWords'
import { matchSections } from './matchSections'
import { melodyOf } from './melodyOf'
import { planParts } from './planParts'
import { playedOnce } from './playedOnce'
import { splitOverRepeats } from './splitOverRepeats'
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
export const LONGEST_TUNE_SECONDS = 120
/** A whole arrangement: a voice may rest a while, or play the interludes. */
const FEWEST_NOTES_WHOLE = 0.55
const MOST_NOTES_WHOLE = 6
const SPARE_NOTES_WHOLE = 200

/** The song's slides laid on the file: which it plays, and when. */
interface Candidate {
  /** The second each slide the file plays starts at. */
  starts: number[]
  /** Which of those each slide of the song is sung to. */
  sectionOf: number[]
  cost: number
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)

/** The best way to lay the slides the file may play on one voice. */
function layOn(
  voice: MidiVoice,
  notes: MidiNote[],
  slides: readonly number[][],
  played: readonly number[],
  sectionOf: number[],
  fileSeconds: number,
): Candidate | null {
  const lines = played.map((slide) => slides[slide] as number[])
  const syllables = sum(lines.map(sum))
  const perSyllable = notes.length / syllables
  const isWhole = played.length === slides.length
  const fits = isWhole
    ? perSyllable >= FEWEST_NOTES_WHOLE &&
      notes.length <= syllables * MOST_NOTES_WHOLE + SPARE_NOTES_WHOLE
    : perSyllable >= FEWEST_NOTES &&
      perSyllable <= MOST_NOTES &&
      fileSeconds <= LONGEST_TUNE_SECONDS
  if (!fits) return null
  const alignment = alignSlides(notes, lines)
  if (!alignment) return null
  const missing = Math.max(0, syllables * 0.9 - notes.length) / syllables
  return {
    starts: alignment.startNotes.map((note) => (notes[note] as MidiNote).start),
    sectionOf,
    cost:
      alignment.cost +
      missing * 2 -
      (MELODY_NAME.test(voice.name) ? 1 : 0) +
      Math.abs(Math.log2(perSyllable)) * (isWhole ? 0.3 : 1),
  }
}

/** How many parts of the file play for these sections. */
const partCount = (sectionOf: readonly number[]) =>
  sectionOf.filter((section, i) => section !== (sectionOf[i - 1] ?? -2) + 1)
    .length

/**
 * Finds when each slide of a song starts in its MIDI file: from the words the
 * file carries if it does, else by laying the slides' lines on its melody,
 * about one note a syllable. Hymn files mostly play one verse, with its
 * refrain: the tune then repeats for the others. `repeats` tells how often it
 * does, when a person chose that. Null when the notes don't fit the song
 * (`repeats` set: the slides are split over them instead).
 */
export function findVerseTimes(
  music: MidiMusic,
  slides: readonly TimedSlide[],
  repeats: number | null = null,
): VerseTiming | null {
  if (slides.length === 0) return null
  const plan = (starts: number[], sectionOf: number[]) =>
    planParts(starts, sectionOf, music.duration, music.tempos)
  const sung = repeats === null ? findSungWords(music, slides) : null
  if (sung) {
    return plan(
      sung,
      slides.map((_, i) => i),
    )
  }

  const english = isEnglish(slides.map((slide) => slide.text).join('\n'))
  const syllablesOf = (reading: BisReading) =>
    slides.map((slide) => {
      const lines = sungLines(slide.text, reading)
      return lines.length > 0
        ? lines.map((line) => countSyllables(line, english))
        : [1]
    })
  const refrains = findRefrains(slides)
  const options = (
    slides.some((slide) => hasBis(slide.text))
      ? BIS_READINGS
      : BIS_READINGS.slice(0, 1)
  ).flatMap((reading) => {
    const syllables = syllablesOf(reading)
    return playedOnce(refrains).flatMap((played) => {
      const sectionOf = matchSections(played, syllables, refrains)
      if (!sectionOf) return []
      if (repeats !== null && partCount(sectionOf) !== repeats) return []
      return [{ syllables, played, sectionOf }]
    })
  })

  let best: Candidate | null = null
  for (const voice of music.voices) {
    const pitch = sum(voice.notes.map((n) => n.pitch)) / voice.notes.length
    if (pitch < LOWEST_AVERAGE_PITCH) continue
    const notes = melodyOf(voice.notes)
    for (const { syllables, played, sectionOf } of options) {
      const candidate = layOn(
        voice,
        notes,
        syllables,
        played,
        sectionOf,
        music.duration,
      )
      if (candidate && (!best || candidate.cost < best.cost)) best = candidate
    }
  }
  if (best) return plan(best.starts, best.sectionOf)
  return repeats === null
    ? null
    : splitOverRepeats(syllablesOf('all').map(sum), repeats, music)
}
