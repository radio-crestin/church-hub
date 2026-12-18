import { runConsoleSlots } from './runConsoleSlots'
import { mixingLogger } from '../../logger'
import { onMixingEvent } from '../../mixingEvents'
import { getActiveConsole } from '../../tools/getActiveConsole'

let started = false

/** As a saved console connects (at start, or chosen, or back after it was lost), its effect chains run again. */
export function runSlotsOnConnect(): void {
  if (started) return
  started = true
  onMixingEvent((event) => {
    if (event.type !== 'status' || event.status.state !== 'connected') return
    const consoleId = getActiveConsole().console?.id
    if (!consoleId) return
    runConsoleSlots(consoleId).catch((error) =>
      mixingLogger.error('Host FX: the effect chains did not start', {
        consoleId,
        error: String(error),
      }),
    )
  })
}
