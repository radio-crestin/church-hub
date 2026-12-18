import { AudioReader } from './AudioReader'
import { decodeWithFfmpeg } from './decodeWithFfmpeg'
import { probeAudio } from './probeAudio'
import { readAudioHeader } from './readAudioHeader'

/**
 * A clip's file as the render reads it, at the recording's `sampleRate` and the clip's `rate`: a WAV or AIFF already
 * at that rate and speed is read as it is; anything else is decoded (and resampled) by FFmpeg into `tempDir` first.
 */
export async function openRenderSource(
  file: string,
  options: {
    tempDir: string
    sampleRate: number
    rate: number
    signal?: AbortSignal
  },
): Promise<AudioReader> {
  const own = readAudioHeader(file)
  if (own && own.sampleRate === options.sampleRate && options.rate === 1) {
    return new AudioReader(file, own)
  }
  return decodeWithFfmpeg(file, own ?? (await probeAudio(file)), {
    dir: options.tempDir,
    sampleRate: options.sampleRate,
    rate: options.rate,
    signal: options.signal,
  })
}
