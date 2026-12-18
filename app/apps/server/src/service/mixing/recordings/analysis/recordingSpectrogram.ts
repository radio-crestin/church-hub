import { readWavInfo } from './readWavInfo'
import { runAnalysisJob } from './runAnalysisJob'
import type { SpectrogramPicture } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { getRecording } from '../getRecording'
import { trackPath } from '../recordingPaths'

/** A spectrogram picture of one track (or a stretch of it), as a PNG; nothing is written to disk. */
export async function recordingSpectrogram(
  id: string,
  index: number,
  fromMs = 0,
  toMs?: number,
  signal?: AbortSignal,
): Promise<SpectrogramPicture & { trackName: string }> {
  const recording = getRecording(id)
  const track = recording.tracks.find((t) => t.index === index)
  if (!track) {
    throw new MixingInputError(
      `"${recording.name}" has no track ${index} (tracks ${recording.tracks.map((t) => t.index).join(', ') || 'none'}).`,
    )
  }
  const path = trackPath(recording, track)
  if (!readWavInfo(path)) {
    throw new MixingInputError(
      `Track ${index} of "${recording.name}" has no readable WAV (${path}).`,
    )
  }
  const picture = await runAnalysisJob(
    { kind: 'spectrogram', path, fromMs, toMs },
    signal,
  )
  return { ...picture, trackName: track.name }
}
