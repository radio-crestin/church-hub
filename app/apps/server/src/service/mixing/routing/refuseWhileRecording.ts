import { routingBusyError } from './routingBusyError'
import { routingHolders } from './routingHolders'

/** Refuses while a recording or the playback runs on this console, naming it (409 `data.text`). */
export function refuseWhileRecording(consoleId: string): void {
  const running = routingHolders.get(consoleId)
  if (running) throw routingBusyError(running)
}
