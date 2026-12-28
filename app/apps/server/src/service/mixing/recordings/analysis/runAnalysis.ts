import type { AnalysisResult, AnalysisTask, TrackPeaks } from './types'
import { runHeavyJob } from '../../../heavy-work/runHeavyJob'
import { MixingInputError } from '../../console/mixingErrors'

/** Pictures are asked for one after another: the next starts at once. */
const IDLE_MS = 30_000

/**
 * Runs an analysis in a helper, so the server stays free; `signal` stops it when the caller gives up, `onTell` hears
 * what it tells on its way (the peaks of each track).
 */
export async function runAnalysis<T extends AnalysisTask>(
  task: T,
  signal?: AbortSignal,
  onTell?: (told: TrackPeaks) => void,
): Promise<AnalysisResult<T>> {
  try {
    return await runHeavyJob<AnalysisResult<T>>('mixer-analysis', task, {
      signal,
      onTell: onTell && ((told) => onTell(told as TrackPeaks)),
      keepMs: IDLE_MS,
    })
  } catch (error) {
    if (signal?.aborted)
      throw new MixingInputError('The analysis was cancelled')
    throw error
  }
}
