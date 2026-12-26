import { statSync } from 'node:fs'

import { readWavInfo } from '../analysis/readWavInfo'
import type { WavInfo } from '../analysis/types'

/**
 * A track's samples in AI Mixing's file: null when it isn't there or isn't mono PCM, the only kind it writes. While
 * recording it brings the header up to date once a second, so a take that never `finished` has samples past what the
 * header says: they run to the end of the file.
 */
export function readTrackWav(path: string, finished: boolean): WavInfo | null {
  const wav = readWavInfo(path)
  if (!wav || wav.float || wav.channels !== 1) return null
  const sampleBytes = wav.bitDepth / 8
  if (![2, 3, 4].includes(sampleBytes)) return null
  const bytes = finished ? wav.dataBytes : statSync(path).size - wav.dataOffset
  const dataBytes = bytes - (bytes % sampleBytes)
  if (dataBytes <= 0) return null
  return {
    ...wav,
    dataBytes,
    durationMs: Math.round((dataBytes / sampleBytes / wav.sampleRate) * 1000),
  }
}
