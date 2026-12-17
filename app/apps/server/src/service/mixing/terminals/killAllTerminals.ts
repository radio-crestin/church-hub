import { terminalRegistry } from './terminalRegistry'

/** Church Hub is quitting: every terminal's programs end now, with no grace. */
export function killAllTerminals(): void {
  for (const session of terminalRegistry.values()) {
    session.close({ grace: false })
  }
  terminalRegistry.clear()
}
