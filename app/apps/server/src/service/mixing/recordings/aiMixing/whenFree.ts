import { setTimeout as sleep } from 'node:timers/promises'

import { importHold } from './importHold'
import { importStatus } from './importStatus'
import { emitMixingEvent } from '../../mixingEvents'

/** How often it looks whether a service went live or a recording started: soon enough to leave them the disk. */
const LOOK_MS = 250

/**
 * Waits while a service is live or a recording runs, telling the app why an import waits (a repair says nothing); it
 * looks four times a second at most, so it can be asked before every block. Ends at once when `signal` stops the import.
 */
export function whenFree(signal: AbortSignal): () => Promise<void> {
  let lookedAt = 0
  return async () => {
    if (Date.now() - lookedAt < LOOK_MS) return
    for (let hold = importHold(); !signal.aborted; hold = importHold()) {
      const running = importStatus.get()
      if (running && running.waiting?.key !== hold?.key) {
        importStatus.update({ waiting: hold })
        emitMixingEvent({ type: 'recordings' })
      }
      if (!hold) break
      await sleep(LOOK_MS, undefined, { signal }).catch(() => undefined)
    }
    lookedAt = Date.now()
  }
}
