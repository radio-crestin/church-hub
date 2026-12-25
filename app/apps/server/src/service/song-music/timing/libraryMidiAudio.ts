import { readFileSync } from 'node:fs'

import { getMusicTiming } from './getMusicTiming'
import { createLogger } from '../../../utils/logger'
import { midiFilePath, saveMidiFile } from '../../midi-audio/midiStore'
import { readMidiDuration } from '../../midi-audio/readMidiDuration'
import type { MidiAudio } from '../../midi-audio/types'

const logger = createLogger('song-music')

/**
 * What a MIDI file of the library plays: its tune as often as its song's
 * verses need, or once when no song is linked to it.
 */
export async function libraryMidiAudio(path: string): Promise<MidiAudio> {
  const hash = saveMidiFile(readFileSync(path))
  const timing = await getMusicTiming({
    path,
    format: 'midi',
    duration: null,
  }).catch((error) => {
    logger.error(`No verse times for ${path}: ${error}`)
    return null
  })
  return {
    hash,
    repeats: timing?.repeats ?? 1,
    seconds: timing?.seconds ?? readMidiDuration(midiFilePath(hash)),
  }
}
