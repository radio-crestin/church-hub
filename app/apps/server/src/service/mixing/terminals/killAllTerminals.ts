import { SHUTDOWN_GRACE_MS } from './constants'
import { sessionIdentities } from './identity/sessionIdentities'
import { terminalRegistry } from './terminalRegistry'

/** Church Hub is quitting: every terminal's programs end after a short grace, and it waits for them. */
export async function killAllTerminals(): Promise<void> {
  const sessions = [...terminalRegistry.values()]
  terminalRegistry.clear()
  sessionIdentities.clear()
  await Promise.all(
    sessions.map((session) => session.close({ graceMs: SHUTDOWN_GRACE_MS })),
  )
}
