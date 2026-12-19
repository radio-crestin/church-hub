import { extname } from 'node:path'

/** The audio files an import reads: WAV and AIFF directly, the rest through FFmpeg. */
export const AUDIO_EXTENSIONS = [
  '.wav',
  '.wave',
  '.bwf',
  '.aif',
  '.aiff',
  '.aifc',
  '.flac',
  '.mp3',
  '.ogg',
  '.m4a',
  '.caf',
  '.opus',
  '.wv',
]

export function isAudioFile(file: string): boolean {
  return AUDIO_EXTENSIONS.includes(extname(file).toLowerCase())
}
