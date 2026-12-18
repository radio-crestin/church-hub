import { probeWithFfmpeg } from './probeWithFfmpeg'
import { readAudioHeader } from './readAudioHeader'
import type { AudioInfo } from './types'

/** A file's format: read from its header (WAV, AIFF), else asked of FFmpeg. */
export async function probeAudio(file: string): Promise<AudioInfo> {
  const own = readAudioHeader(file)
  if (!own) return probeWithFfmpeg(file)
  const { dataOffset: _, bigEndian: __, ...info } = own
  return info
}
