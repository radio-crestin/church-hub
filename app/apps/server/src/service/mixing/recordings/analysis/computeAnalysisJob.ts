import { analyzeTracks } from './analyzeTracks'
import { spectrogramPicture } from './spectrogramPicture'
import type { AnalysisJob, AnalysisResult } from './types'
import { wavPeaks } from './wavPeaks'
import { alignTrackFiles } from '../align/alignTrackFiles'

/** Runs one analysis job on this thread (the worker's side). */
export function computeAnalysisJob<J extends AnalysisJob>(
  job: J,
): AnalysisResult<J> {
  switch (job.kind) {
    case 'analyze':
      return analyzeTracks(job) as AnalysisResult<J>
    case 'peaks':
      return Object.fromEntries(
        job.tracks.map((t) => [t.index, wavPeaks(t.path, job.bins)]),
      ) as AnalysisResult<J>
    case 'align':
      return alignTrackFiles(job) as AnalysisResult<J>
    case 'spectrogram':
      return spectrogramPicture(
        job.path,
        job.fromMs,
        job.toMs,
      ) as AnalysisResult<J>
  }
}
