import { currentListen } from './currentListen'
import { endListen } from './endListen'
import { inConsoleTurn } from '../changes/consoleTurn'

/** Ends the listen on now, whoever started it (endListen), in the console's turn. */
export function stopListen(): Promise<{ restoreFailed: string[] }> {
  return inConsoleTurn(async () => {
    const now = currentListen()
    return now ? endListen(now) : { restoreFailed: [] }
  })
}
