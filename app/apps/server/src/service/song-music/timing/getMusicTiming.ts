import { readFileSync } from 'node:fs'

import { findMidiTiming } from './findMidiTiming'
import { getTimedSlides } from './getTimedSlides'
import { saveMidiFile } from '../../midi-audio/midiStore'
import { verseStartTimes } from '../../midi-audio/verseStartTimes'
import type { MusicFile } from '../../music/types'
import { getSongMusicLink } from '../songMusicLinks'
import type { MusicTiming } from '../types'

export type TimedFile = Pick<MusicFile, 'path' | 'format' | 'duration'>

/**
 * When each slide of a file's song shows while it plays: the times set by
 * ear, else the ones found in its notes, else an even split. `tryRepeats`
 * finds them for a tune played that often, whatever was saved. Null when the
 * file has no song, or nothing to time.
 */
export async function getMusicTiming(
  file: TimedFile,
  tryRepeats?: number,
): Promise<MusicTiming | null> {
  const link = getSongMusicLink(file.path)
  if (!link) return null
  const slides = getTimedSlides(link.songId)
  if (slides.length === 0) return null

  const setByEar =
    link.verseTimes && tryRepeats === undefined
      ? (JSON.parse(link.verseTimes) as number[])
      : null
  // Slides added or removed since: the times no longer fit them.
  const byEar =
    setByEar?.length === slides.length
      ? { source: 'ear' as const, times: setByEar }
      : null

  if (file.format === 'midi') {
    const hash = saveMidiFile(readFileSync(file.path))
    const repeats = tryRepeats ?? link.repeats
    const found = await findMidiTiming(link, hash, slides, repeats)
    return { ...found, ...byEar }
  }
  if (!file.duration) return null
  return {
    source: 'even',
    parts: [{ at: 0, from: 0, to: file.duration }],
    seconds: file.duration,
    times: verseStartTimes(slides.length, file.duration, null),
    ...byEar,
  }
}
