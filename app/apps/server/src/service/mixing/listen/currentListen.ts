import { readListen } from './store/readListen'
import type { ListenSession } from './types'
import { currentSession } from '../console/consoleConnection'
import type { ConsoleSession } from '../console/consoleSession'
import { getActiveConsole } from '../tools/getActiveConsole'

let listening: ListenSession | null = null
/** The connection `listening` was read for: a new one (a reconnect, a restart) reads the kept listen again. */
let readFor: ConsoleSession | null = null

/**
 * The listen on now, on the connected console. A listen outlives its
 * connection: after a reconnect or a restart it is picked up again from
 * what was kept for that console, so ending it still puts the person's own
 * solos back.
 */
export function currentListen(): ListenSession | null {
  const session = currentSession()
  if (!session) return null
  if (readFor !== session) {
    readFor = session
    const consoleId = getActiveConsole().console?.id
    const kept = consoleId ? readListen(consoleId) : null
    listening = kept && { ...kept, session }
  }
  return listening
}

/** The listen as it is now on the connected console (kept by startListen and endListen). */
export function setCurrentListen(next: ListenSession | null): void {
  listening = next
  readFor = currentSession()
}
