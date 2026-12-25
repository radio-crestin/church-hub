import { existsSync, utimesSync } from 'node:fs'

import { midiAudioPath, midiFilePath } from './midiStore'
import { runMidiJob } from './runMidiJob'
import { SOUND_FONT_PATH } from './soundFontPath'
import { trimMidiAudioCache } from './trimMidiAudioCache'
import type { MidiAudio } from './types'
import { createLogger } from '../../utils/logger'

const logger = createLogger('midi-audio')

const rendering = new Map<string, Promise<string>>()

export function isMidiAudioReady(audio: MidiAudio): boolean {
  return existsSync(midiAudioPath(audio))
}

/**
 * The MIDI file's audio as a WAV the audio player can play: rendered once,
 * then cached next to the file. A render asked for twice runs once.
 */
export function renderMidiAudio(audio: MidiAudio): Promise<string> {
  const outPath = midiAudioPath(audio)
  if (isMidiAudioReady(audio)) {
    // Played now: the last the cache would drop.
    utimesSync(outPath, new Date(), new Date())
    return Promise.resolve(outPath)
  }
  const running = rendering.get(outPath)
  if (running) return running

  const started = Date.now()
  const job = runMidiJob({
    type: 'render',
    midiPath: midiFilePath(audio.hash),
    soundFontPath: SOUND_FONT_PATH,
    outPath,
    repeats: audio.repeats,
    seconds: audio.seconds,
  })
    .then(() => {
      logger.info(
        `Rendered MIDI ${audio.hash.slice(0, 8)} (${audio.repeats}x) in ${Date.now() - started} ms`,
      )
      trimMidiAudioCache(outPath).catch((error) => {
        logger.warning(`Trimming the MIDI audio failed: ${error}`)
      })
      return outPath
    })
    .finally(() => rendering.delete(outPath))
  rendering.set(outPath, job)
  return job
}
