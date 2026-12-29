import { currentListen } from './currentListen'
import { askFirst, phonesInUse } from './phonesInUse'
import { readSoloState } from './readSoloState'
import type { Listener } from './types'
import { connectedSession } from '../console/consoleConnection'

/**
 * Holds an agent back from changing what the headphones play while someone uses them or a service is live, until the
 * person said yes. A person is never held back. A listen runs it in the console's turn, right before the solos
 * change, so nobody's solo comes in between.
 */
export async function agentAsksFirst(
  by: Listener,
  personAgreed: boolean,
  again?: string,
): Promise<void> {
  if (by.agent === null || personAgreed) return
  const listen = currentListen()
  if (listen && !isOwnListen(by)) {
    throw askFirst([`someone is listening to ${listen.label}`], again)
  }
  // Its own listen's solo is nobody's, but someone may have soloed another strip, or gone live, since it began.
  const session = connectedSession()
  const why = phonesInUse(
    await readSoloState(session),
    session.address.kind,
    listen?.label,
  )
  if (why.length > 0) throw askFirst(why, again)
}

/** The listen on now is one this agent started: ending it only gives the person their solos back. */
export function isOwnListen(by: Listener): boolean {
  const listen = currentListen()
  return listen?.by.agent === by.agent && listen?.by.userId === by.userId
}
