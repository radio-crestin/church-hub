import { downsamplePeaks } from './downsamplePeaks'
import { finishedRecordingPeaks } from './finishedRecordingPeaks'
import { isFinished } from './isFinished'
import { runAnalysisJob } from './runAnalysisJob'
import { trackFiles } from './trackFiles'
import { getRecording } from '../getRecording'

/**
 * Each track's waveform as `bins` peaks (0..1), by track number. A finished recording's come from the peaks read once
 * for it (finishedRecordingPeaks); one still being written is read now, as far as it goes.
 */
export async function recordingPeaks(
  id: string,
  bins = 400,
  signal?: AbortSignal,
): Promise<Record<number, number[]>> {
  const recording = getRecording(id)
  if (!isFinished(recording)) {
    return runAnalysisJob(
      { kind: 'peaks', tracks: trackFiles(recording), bins },
      signal,
    )
  }
  const peaks = await finishedRecordingPeaks(recording)
  return Object.fromEntries(
    Object.entries(peaks).map(([track, p]) => [
      track,
      downsamplePeaks(p, bins),
    ]),
  )
}
