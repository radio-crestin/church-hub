import { closeSync, openSync, writeFileSync } from 'node:fs'

import { averageSamples } from './averageSamples'
import { encodeWavFloat32 } from '../../audio/encodeWavFloat32'
import { readFrames } from '../../recordings/analysis/readFrames'
import { readWavInfo } from '../../recordings/analysis/readWavInfo'

/** Reads a take's samples: the whole mono recording measure.sweep wrote. */
function readTake(path: string): { samples: Float32Array; sampleRate: number } {
  const info = readWavInfo(path)
  if (!info) throw new Error(`The sweep's recording ${path} is not a WAV`)
  const fd = openSync(path, 'r')
  try {
    const frames = Math.floor(
      info.dataBytes / ((info.bitDepth / 8) * info.channels),
    )
    return {
      samples: readFrames(fd, info, 0, frames),
      sampleRate: info.sampleRate,
    }
  } finally {
    closeSync(fd)
  }
}

/**
 * Averages the recordings of several sweeps of one speaker into `out` (a
 * float WAV): each starts with its sweep on the one sound card, so they are
 * in step, and the room's noise, which is not, falls by 3 dB per doubling.
 */
export function averageTakes(paths: string[], out: string): void {
  const takes = paths.map(readTake)
  const sampleRate = takes[0]?.sampleRate ?? 48_000
  writeFileSync(
    out,
    encodeWavFloat32(averageSamples(takes.map((t) => t.samples)), sampleRate),
  )
}
