import { currentListen } from './currentListen'
import { askFirst, phonesInUse } from './phonesInUse'
import { readSoloState } from './readSoloState'
import type { Listener } from './types'
import { connectedSession } from '../console/consoleConnection'

/**
 * Holds an agent back from changing what the headphones play while someone uses them or a service is live, until the
 * person said yes. A person is never held back, nor is an agent on the listen it started itself. A listen
 * runs it in the console's turn, right before the solos change, so nobody's solo comes in between.
 */
export async function agentAsksFirst(
  by: Listener,
  personAgreed: boolean,
  again?: string,
): Promise<void> {
  if (by.agent === null || personAgreed) return
  const listen = currentListen()
  if (!listen) {
    const session = connectedSession()
    const why = phonesInUse(await readSoloState(session), session.address.kind)
    if (why.length > 0) throw askFirst(why, again)
    return
  }
  // Its own: the person said yes when it began, and ending it gives them their solos back.
  if (listen.by.agent === by.agent && listen.by.userId === by.userId) return
  throw askFirst([`someone is listening to ${listen.label}`], again)
}
