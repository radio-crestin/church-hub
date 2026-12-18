import { getCapture } from './captures'
import { MixingInputError } from '../console/mixingErrors'
import { runAnalysisJob } from '../recordings/analysis/runAnalysisJob'
import type { SpectrogramPicture } from '../recordings/analysis/types'

/** A spectrogram picture of one capture track (its window, or a stretch of it), as a PNG; nothing is written. */
export async function captureSpectrogram(
  captureId: string,
  track: number,
  fromS = 0,
  toS?: number,
  signal?: AbortSignal,
): Promise<SpectrogramPicture & { label: string }> {
  const capture = getCapture(captureId)
  const chosen = capture.tracks.find((t) => t.track === track)
  if (!chosen) {
    throw new MixingInputError(
      `Capture ${captureId} has no track ${track} (tracks 1-${capture.tracks.length}).`,
    )
  }
  const endS = capture.startS + capture.durationS
  const picture = await runAnalysisJob(
    {
      kind: 'spectrogram',
      path: chosen.path,
      fromMs: (capture.startS + fromS) * 1000,
      toMs: Math.min(endS, capture.startS + (toS ?? capture.durationS)) * 1000,
    },
    signal,
  )
  return { ...picture, label: chosen.label }
}
