import { agentAsksFirst } from './agentAsksFirst'
import { currentListen } from './currentListen'
import { endListen } from './endListen'
import { readSoloState } from './readSoloState'
import type { Listener } from './types'
import { writeSoloValues } from './writeSoloValues'
import { inConsoleTurn } from '../changes/consoleTurn'
import { connectedSession } from '../console/consoleConnection'
import { MixingConflictError } from '../console/mixingErrors'
import { mixingLogger } from '../logger'

/**
 * Clear solo, as the console's own button: a listen on now ends first, then
 * every solo switch still on goes off, as one change-log group
 * (writeSoloValues: undo solos them again). Runs in the console's turn, so a
 * listen starting meanwhile waits; an agent asks first. Returns how many switches it turned off.
 */
export function clearSolo(
  by: Listener,
  personAgreed = false,
): Promise<{ cleared: number }> {
  return inConsoleTurn(async () => {
    await agentAsksFirst(by, personAgreed)
    const listen = currentListen()
    if (listen) {
      await endListen(listen)
      // The solos an agent's own listen had remembered are the person's.
      await agentAsksFirst(by, personAgreed)
    }
    const { switches } = await readSoloState(connectedSession())
    const on = switches.filter((s) => s.value === 'ON')
    if (on.length > 0) {
      const { failed } = await writeSoloValues(
        on.map((s) => ({ address: s.address, value: 'OFF' })),
        by,
        'Clear solo',
      )
      if (failed) {
        throw new MixingConflictError(
          `The console didn't take ${failed.change.param}: ${failed.error}`,
        )
      }
    }
    mixingLogger.info('Solo cleared', { switches: on.length })
    return { cleared: on.length }
  })
}
