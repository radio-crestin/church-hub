import { onMixingEvent } from '../mixingEvents'
import type { MixStrip } from '../types'

/**
 * Waits until the console changes (on the desk, in another app or from Church
 * Hub), at most `waitMs`; returns the strips and other targets that changed,
 * or none on time-out. AI Mixing: osc_watch_scene.
 */
export function waitForMixerChange(
  waitMs = 20_000,
): Promise<{ strips: MixStrip[]; targets: string[] }> {
  return new Promise((resolve) => {
    const done = (strips: MixStrip[], targets: string[]) => {
      clearTimeout(timer)
      stop()
      resolve({ strips, targets })
    }
    const timer = setTimeout(() => done([], []), waitMs)
    const stop = onMixingEvent((event) => {
      if (event.type === 'strips') done(event.strips, [])
      if (event.type === 'params') done([], event.targets)
    })
  })
}
