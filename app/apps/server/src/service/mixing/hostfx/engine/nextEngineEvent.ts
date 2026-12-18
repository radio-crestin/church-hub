import { onAudioEvent } from '../../audio/audioSidecarClient'
import type { AudioEvent } from '../../audio/types'

/**
 * Resolves on the audio process's next event that `wanted` takes, or after
 * `ms` (false then); `cancel` stops listening (resolving false).
 */
export function nextEngineEvent(
  wanted: (event: AudioEvent) => boolean,
  ms: number,
): Promise<boolean> & { cancel: () => void } {
  let cancel = () => {}
  const seen = new Promise<boolean>((resolve) => {
    const done = (value: boolean) => {
      clearTimeout(timer)
      stop()
      resolve(value)
    }
    const stop = onAudioEvent((event) => {
      if (wanted(event)) done(true)
    })
    const timer = setTimeout(() => done(false), Math.max(0, ms))
    cancel = () => done(false)
  })
  return Object.assign(seen, { cancel })
}
