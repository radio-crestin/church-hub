import { mixIsHeard } from '../../../broadcast/output/mixIsHeard'
import { onMixingEvent } from '../../../mixingEvents'

/** Whether OBS reads the broadcast mix's feed within `timeoutMs`. */
export function waitForMixFeed(timeoutMs: number): Promise<boolean> {
  if (mixIsHeard()) return Promise.resolve(true)
  return new Promise((resolve) => {
    const done = (value: boolean) => {
      clearTimeout(timer)
      stop()
      resolve(value)
    }
    const timer = setTimeout(() => done(false), timeoutMs)
    const stop = onMixingEvent(() => {
      if (mixIsHeard()) done(true)
    })
  })
}
