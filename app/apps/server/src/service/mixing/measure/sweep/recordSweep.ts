import type { SweepAnswer, SweepRig } from './types'
import { audioRequest } from '../../audio/audioSidecarClient'
import { mixingLogger } from '../../logger'

/** Past the sweep and its decay: the stream opening and the sound card's way back. */
const MARGIN_MS = 30_000
/** The client waits past the audio process's own limit, so its `timeout` answer arrives first. */
const CLIENT_MARGIN_MS = 5_000

/** Stops the sweep playing (measure.stop): its own request then answers that it was stopped. */
function stopSweep(): void {
  audioRequest('measure.stop').catch((error: unknown) =>
    mixingLogger.warn('measure: the sweep could not be stopped', {
      error: String(error),
    }),
  )
}

/**
 * Plays one sweep on the rig's output while recording its input
 * (measure.sweep), the recording written as a WAV at `path`, with the rig's
 * silence after it for the room's decay. A caller that gives up stops it.
 */
export async function recordSweep(
  rig: SweepRig,
  path: string,
  sweep: { f1: number; f2: number; durationS: number; levelDbfs: number },
): Promise<SweepAnswer> {
  rig.signal?.throwIfAborted()
  const timeoutMs = (sweep.durationS + rig.silenceS) * 1000 + MARGIN_MS
  rig.signal?.addEventListener('abort', stopSweep, { once: true })
  try {
    return await audioRequest<SweepAnswer>(
      'measure.sweep',
      {
        device: rig.device,
        output: rig.output,
        input: rig.input,
        path,
        sampleRate: rig.sampleRate,
        sweep: { ...sweep, silenceS: rig.silenceS },
        timeoutMs,
      },
      timeoutMs + CLIENT_MARGIN_MS,
    )
  } finally {
    rig.signal?.removeEventListener('abort', stopSweep)
  }
}
