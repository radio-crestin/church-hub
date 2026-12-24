import { parseFile } from 'music-metadata'

import type { AudioFormat } from './types'
import { createLogger } from '../../utils/logger'
import { readMidiDuration } from '../midi-audio/readMidiDuration'

const logger = createLogger('music/metadata')

export interface AudioMetadata {
  duration: number | null
  artist: string | null
  album: string | null
  title: string | null
  genre: string | null
  year: number | null
  trackNumber: number | null
}

const NO_METADATA: AudioMetadata = {
  duration: null,
  artist: null,
  album: null,
  title: null,
  genre: null,
  year: null,
  trackNumber: null,
}

export async function extractAudioMetadata(
  filePath: string,
  format: AudioFormat,
): Promise<AudioMetadata> {
  try {
    // A MIDI file's track names say who sequenced it, not what it plays.
    if (format === 'midi') {
      return { ...NO_METADATA, duration: readMidiDuration(filePath) }
    }
    const metadata = await parseFile(filePath, { duration: true })

    return {
      duration: metadata.format.duration ?? null,
      artist: metadata.common.artist ?? null,
      album: metadata.common.album ?? null,
      title: metadata.common.title ?? null,
      genre: metadata.common.genre?.[0] ?? null,
      year: metadata.common.year ?? null,
      trackNumber: metadata.common.track?.no ?? null,
    }
  } catch (error) {
    logger.debug(`Failed to extract metadata from ${filePath}: ${error}`)
    return NO_METADATA
  }
}
