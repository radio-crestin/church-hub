import { join } from 'node:path'

import { MAX_HEAR_SECONDS } from './hearingDefaults'
import { audioRequest } from '../audio/audioSidecarClient'
import { MixingInputError } from '../console/mixingErrors'
import { captureDir } from '../mixAnalysis/capturePaths'
import { getCapture } from '../mixAnalysis/captures'

export interface Clip {
  path: string
  label: string
  seconds: number
}

/**
 * One capture track's stretch as a 16-bit mono WAV in the capture's folder, cut by the audio process (a recording's
 * RF64 file too): what a model hears. At most MAX_HEAR_SECONDS from `fromS` (s into the capture).
 */
export async function cutClip(
  captureId: string,
  track: number,
  fromS: number,
  seconds: number,
): Promise<Clip> {
  const capture = getCapture(captureId)
  const chosen = capture.tracks.find((t) => t.track === track)
  if (!chosen) {
    throw new MixingInputError(
      `Capture ${captureId} has no track ${track} (tracks 1-${capture.tracks.length}).`,
    )
  }
  if (fromS >= capture.durationS) {
    throw new MixingInputError(
      `The capture is ${capture.durationS.toFixed(1)} s long: start before that.`,
    )
  }
  const durationS = Math.min(
    seconds,
    MAX_HEAR_SECONDS,
    capture.durationS - fromS,
  )
  const out = join(captureDir(captureId), `hear-${track}-${Date.now()}.wav`)
  const rendered = await audioRequest<{ frames: number; sampleRate: number }>(
    'acoustics.render',
    {
      path: chosen.path,
      startS: capture.startS + fromS,
      durationS,
      out,
      format: 'pcm16',
      ops: [],
    },
  )
  return {
    path: out,
    label: chosen.label,
    seconds: rendered.frames / rendered.sampleRate,
  }
}
