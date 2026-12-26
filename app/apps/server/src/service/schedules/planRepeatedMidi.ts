import { midiFilePath, readMidiDuration, runMidiTask } from '../midi-audio'
import { getTimedSlides, type MusicTiming } from '../song-music'
import {
  findRefrains,
  LONGEST_TUNE_SECONDS,
  type VerseTiming,
} from '../verse-timing'

/** How many verses a tune plays for: a refrain is sung in its verse's round. */
function versesOf(refrains: readonly boolean[]): number {
  if (!refrains.includes(true)) return refrains.length
  return refrains.filter(
    (isRefrain, i) => !isRefrain && refrains[i - 1] !== false,
  ).length
}

/**
 * How a MIDI file plays with its tune repeated until the song's last slide.
 * Null when its notes don't fit the song's words; `guess` then plays it once
 * for each verse.
 */
export async function planRepeatedMidi(
  hash: string,
  songId: number,
  { guess }: { guess: boolean },
): Promise<MusicTiming | null> {
  const slides = getTimedSlides(songId)
  if (slides.length === 0) return null
  const midiPath = midiFilePath(hash)
  const find = (repeats: number | null): Promise<VerseTiming | null> =>
    runMidiTask({ type: 'find-verse-times', midiPath, slides, repeats })
  const found = await find(null)
  if (found) return { ...found, source: 'found' }
  if (!guess) return null
  const isTune = readMidiDuration(midiPath) <= LONGEST_TUNE_SECONDS
  const guessed = await find(isTune ? versesOf(findRefrains(slides)) : 1)
  return guessed && { ...guessed, source: 'even' }
}
