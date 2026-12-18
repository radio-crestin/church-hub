import { onAudioEvent } from '../../audio/audioSidecarClient'
import type { AudioEvent } from '../../audio/types'

/** Resolves on the audio process's next event that `wanted` takes, or after `ms` (false then). */
export function nextEngineEvent(
  wanted: (event: AudioEvent) => boolean,
  ms: number,
): Promise<boolean> {
  return new Promise((resolve) => {
    const done = (seen: boolean) => {
      clearTimeout(timer)
      stop()
      resolve(seen)
    }
    const stop = onAudioEvent((event) => {
      if (wanted(event)) done(true)
    })
    const timer = setTimeout(() => done(false), Math.max(0, ms))
  })
}
