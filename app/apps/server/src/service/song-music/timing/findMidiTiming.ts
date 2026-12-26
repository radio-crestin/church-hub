import { createHash } from 'node:crypto'

import { saveInBackground } from '../../../db/writeTurns'
import { createLogger } from '../../../utils/logger'
import {
  midiFilePath,
  readMidiDuration,
  runMidiTask,
  verseStartTimes,
  wholeFile,
} from '../../midi-audio'
import type { TimedSlide, VerseTiming } from '../../verse-timing'
import { keepFoundTiming, type SongMusicLink } from '../songMusicLinks'

const logger = createLogger('song-music')

/** Goes up with the rules of finding: what older ones found is found again. */
const RULES = 2

/** What a link keeps: the timing found, and what it was found from. */
interface KeptTiming {
  key: string
  timing: VerseTiming | null
}

const finding = new Map<string, Promise<VerseTiming | null>>()

/**
 * When each slide starts in a MIDI file, found from its notes with the tune
 * played `repeats` times (null = as often as the slides need). Found once,
 * then kept with the link while the file and the slides stay the same. Null
 * when its notes don't fit the words.
 */
async function findInNotes(
  link: SongMusicLink,
  hash: string,
  slides: TimedSlide[],
  repeats: number | null,
): Promise<VerseTiming | null> {
  const key = createHash('sha256')
    .update(JSON.stringify([RULES, hash, slides, repeats]))
    .digest('hex')
  const kept = link.foundTiming
    ? (JSON.parse(link.foundTiming) as KeptTiming)
    : null
  if (kept?.key === key) return kept.timing

  const running = finding.get(key)
  if (running) return running
  const started = Date.now()
  const job = runMidiTask({
    type: 'find-verse-times',
    midiPath: midiFilePath(hash),
    slides,
    repeats,
  })
    .then(async (timing) => {
      logger.info(
        `Verse times of song ${link.songId} ${timing ? 'found' : 'not found'} in ${Date.now() - started} ms`,
      )
      // One tried out in the times' dialog isn't the link's own.
      if (repeats === link.repeats) {
        await saveInBackground(() =>
          keepFoundTiming(link.id, JSON.stringify({ key, timing })),
        )
      }
      return timing
    })
    .finally(() => finding.delete(key))
  finding.set(key, job)
  return job
}

/** The timing found in a MIDI file, or its slides split evenly. */
export async function findMidiTiming(
  link: SongMusicLink,
  hash: string,
  slides: TimedSlide[],
  repeats: number | null,
): Promise<VerseTiming & { source: 'found' | 'even' }> {
  const found = await findInNotes(link, hash, slides, repeats)
  if (found) return { source: 'found', ...found }
  const { parts, seconds } = wholeFile(
    hash,
    readMidiDuration(midiFilePath(hash)),
  )
  return {
    source: 'even',
    parts,
    seconds,
    times: verseStartTimes(slides.length, seconds, null),
  }
}
