import { deleteRoutingRestore } from './deleteRoutingRestore'
import { pendingRestore } from './pendingRestore'
import { emitMixingEvent } from '../mixingEvents'
import { currentConsole } from '../recordings/currentConsole'

/** Forgets the connected console's restore point, leaving the console as it is. */
export function discardRestore(): { consoleId: string; discarded: boolean } {
  const { key } = currentConsole()
  if (!pendingRestore(key)) return { consoleId: key, discarded: false }
  deleteRoutingRestore(key)
  emitMixingEvent({ type: 'recordings' })
  return { consoleId: key, discarded: true }
}
