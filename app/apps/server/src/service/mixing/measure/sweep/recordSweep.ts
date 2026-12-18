import type { SweepAnswer, SweepRig } from './types'
import { audioRequest } from '../../audio/audioSidecarClient'

/** Past the sweep and its decay: the stream opening and the sound card's way back. */
const MARGIN_MS = 30_000
/** The client waits past the audio process's own limit, so its `timeout` answer arrives first. */
const CLIENT_MARGIN_MS = 5_000
/** room-acoustics' silence after the sweep when none is given (s). */
const DEFAULT_SILENCE_S = 1.5

/**
 * Plays one sweep on the rig's output while recording its input
 * (measure.sweep), the recording written as a WAV at `path`.
 */
export function recordSweep(
  rig: SweepRig,
  path: string,
  sweep: { f1: number; f2: number; durationS: number; levelDbfs: number },
): Promise<SweepAnswer> {
  const timeoutMs = (sweep.durationS + DEFAULT_SILENCE_S) * 1000 + MARGIN_MS
  return audioRequest<SweepAnswer>(
    'measure.sweep',
    {
      device: rig.device,
      output: rig.output,
      input: rig.input,
      path,
      sampleRate: rig.sampleRate,
      sweep,
      timeoutMs,
    },
    timeoutMs + CLIENT_MARGIN_MS,
  )
}
