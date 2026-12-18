import { currentListen } from './currentListen'
import { endListen } from './endListen'
import { readSoloState } from './readSoloState'
import { inConsoleTurn } from '../changes/consoleTurn'
import { connectedSession } from '../console/consoleConnection'
import { writeOwnValue } from '../console/writeOwnValue'
import { mixingLogger } from '../logger'

/**
 * Clear solo, as the console's own button: a listen on now ends first, then
 * every solo switch still on goes off. Solos are the desk's state, so
 * nothing is logged (writeOwnValue). Runs in the console's turn, so a listen
 * starting meanwhile waits. Returns how many switches it turned off.
 */
export function clearSolo(): Promise<{ cleared: number }> {
  return inConsoleTurn(async () => {
    const listen = currentListen()
    if (listen) await endListen(listen)
    const session = connectedSession()
    const { switches } = await readSoloState(session)
    const on = switches.filter((s) => s.value === 'ON')
    for (const s of on) await writeOwnValue(session, s.address, 'OFF')
    mixingLogger.info('Solo cleared', { switches: on.length })
    return { cleared: on.length }
  })
}
