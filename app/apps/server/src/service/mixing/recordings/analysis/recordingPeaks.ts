import { getRecordingAnalysis } from './getRecordingAnalysis'
import { isFinished } from './isFinished'
import { runAnalysisJob } from './runAnalysisJob'
import { trackFiles } from './trackFiles'
import { upsertRecordingAnalysis } from './upsertRecordingAnalysis'
import { getRecording } from '../getRecording'

/** Each track's waveform as `bins` peaks (0..1), by track number; cached once the recording is finished. */
export async function recordingPeaks(
  id: string,
  bins = 400,
  signal?: AbortSignal,
): Promise<Record<number, number[]>> {
  const recording = getRecording(id)
  const key = `peaks:${bins}`
  const finished = isFinished(recording)
  const cached = finished
    ? getRecordingAnalysis<Record<number, number[]>>(id, key)
    : null
  if (cached) return cached
  const peaks = await runAnalysisJob(
    { kind: 'peaks', tracks: trackFiles(recording), bins },
    signal,
  )
  if (finished) upsertRecordingAnalysis(id, key, peaks)
  return peaks
}
