import { currentConsole } from '../recordings/currentConsole'
import { routingBusyError } from '../routing/routingBusyError'
import { routingHolders } from '../routing/routingHolders'

/** Refuses a listen's take while a recording or the playback holds the console, naming it (409, `busy.*`). */
export function refuseWhileHeld(): void {
  const held = routingHolders.get(currentConsole().key)
  if (held) throw routingBusyError(held)
}
