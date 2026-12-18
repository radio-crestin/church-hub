import { alignSignals } from './alignSignals'
import { readWavSection } from './readWavSection'
import type { Alignment } from './types'
import { MixingInputError } from '../../console/mixingErrors'

/**
 * The worker's side of align_tracks: reads the two sections and lines them up. What the person asked wrong (too
 * short, silent, two rates) comes back as `refused`, so the server answers it as their mistake, not a failure.
 */
export function alignTrackFiles(job: {
  pathA: string
  pathB: string
  fromMs: number
  toMs: number
  maxLagMs: number
}): Alignment | { refused: string } {
  try {
    const a = readWavSection(job.pathA, job.fromMs, job.toMs)
    const b = readWavSection(job.pathB, job.fromMs, job.toMs)
    if (a.sampleRate !== b.sampleRate)
      throw new MixingInputError('The two tracks have different sample rates.')
    return alignSignals(a.samples, b.samples, a.sampleRate, job.maxLagMs)
  } catch (error) {
    if (error instanceof MixingInputError) return { refused: error.message }
    throw error
  }
}
