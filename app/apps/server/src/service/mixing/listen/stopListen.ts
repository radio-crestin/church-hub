import { agentAsksFirst, isOwnListen } from './agentAsksFirst'
import { currentListen } from './currentListen'
import { endListen } from './endListen'
import type { Listener } from './types'
import { inConsoleTurn } from '../changes/consoleTurn'

/** Ends the listen on now, whoever started it (endListen), in the console's turn. An agent asks before it ends a person's. */
export function stopListen(
  by: Listener,
  personAgreed = false,
): Promise<{ restoreFailed: string[] }> {
  return inConsoleTurn(async () => {
    const now = currentListen()
    if (!now) return { restoreFailed: [] }
    if (!isOwnListen(by)) await agentAsksFirst(by, personAgreed)
    return endListen(now)
  })
}
