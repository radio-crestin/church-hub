import { basename } from 'node:path'

import { removeStaleSessions } from './agent-sessions/removeStaleSessions'
import { terminalRegistry } from './terminalRegistry'
import { mixingLogger } from '../logger'

/** At start-up: session folders older than a week go, in the background. */
export function startTerminals(): void {
  setTimeout(() => {
    try {
      const inUse = new Set(
        [...terminalRegistry.values()].map((session) =>
          basename(session.sessionDir),
        ),
      )
      removeStaleSessions(inUse)
    } catch (error) {
      mixingLogger.warn('Cleaning old agent sessions failed', {
        error: String(error),
      })
    }
  }, 0)
}
