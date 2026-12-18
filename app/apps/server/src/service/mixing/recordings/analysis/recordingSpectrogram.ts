import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { readWavInfo } from './readWavInfo'
import { runAnalysisJob } from './runAnalysisJob'
import type { SpectrogramPicture } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { getRecording } from '../getRecording'
import { recordingDir, trackPath } from '../recordingPaths'

/** A spectrogram picture of one track (or a stretch of it), saved next to the recording; the PNG and where it went. */
export async function recordingSpectrogram(
  id: string,
  index: number,
  fromMs = 0,
  toMs?: number,
  signal?: AbortSignal,
): Promise<SpectrogramPicture & { pngPath: string; trackName: string }> {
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
  const dir = recordingDir(id)
  mkdirSync(dir, { recursive: true })
  const pngPath = join(
    dir,
    `spectrogram-track-${String(index).padStart(2, '0')}-${Math.round(fromMs)}-${toMs === undefined ? 'end' : Math.round(toMs)}.png`,
  )
  writeFileSync(pngPath, picture.png)
  return { ...picture, pngPath, trackName: track.name }
}
