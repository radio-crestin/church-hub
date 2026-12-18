import { terminalRegistry } from './terminalRegistry'

/** Church Hub is quitting: every terminal's programs end now, with no grace, and it waits for them. */
export async function killAllTerminals(): Promise<void> {
  const sessions = [...terminalRegistry.values()]
  terminalRegistry.clear()
  await Promise.all(sessions.map((session) => session.close({ grace: false })))
}
