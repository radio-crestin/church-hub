import { closeSync, openSync } from 'node:fs'

import { MixingInputError } from '../../console/mixingErrors'
import { readFrames } from '../analysis/readFrames'
import { readWavInfo } from '../analysis/readWavInfo'

/** The first channel of a WAV between two times, as mono samples. */
export function readWavSection(
  file: string,
  fromMs: number,
  toMs: number,
): { samples: Float32Array; sampleRate: number } {
  const info = readWavInfo(file)
  if (!info) throw new MixingInputError(`${file} is not a WAV file`)
  const count = Math.max(
    0,
    Math.floor(((toMs - fromMs) / 1000) * info.sampleRate),
  )
  const fd = openSync(file, 'r')
  try {
    return {
      samples: readFrames(fd, info, fromMs, count),
      sampleRate: info.sampleRate,
    }
  } finally {
    closeSync(fd)
  }
}
