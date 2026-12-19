import { randomUUID } from 'node:crypto'
import { soloSwitchAddress } from '@church-hub/mixer-osc'

import { setCurrentListen } from './currentListen'
import { deleteListen } from './store/deleteListen'
import type { ListenSession } from './types'
import { writeSoloValues } from './writeSoloValues'
import { mixingLogger } from '../logger'
import { emitMixingEvent } from '../mixingEvents'

/**
 * Ends a listen: its own solo off first, so the phones go quiet, then every
 * solo setting and switch as the console had them before, as one change-log
 * group (writeSoloValues, one write each) in the listener's name. Never
 * throws on a value the console didn't take: returns what didn't go back,
 * and the listen stays on (kept for its console) so ending
 * it again, after a reconnect too, still puts the person's solos back. Runs
 * in the console's turn (stopListen, listenThroughLoop).
 */
export async function endListen(
  now: ListenSession,
): Promise<{ restoreFailed: string[] }> {
  const writes = [
    { address: soloSwitchAddress(now.soloSwitch), value: 'OFF' },
    ...now.saved.settings,
    ...now.saved.switches.filter((s) => s.value === 'ON'),
  ]
  const failed: string[] = []
  const reason = `Listen ended: ${now.label}`
  const groupId = randomUUID()
  // One write each, so a value the console refuses never keeps the rest from going back.
  for (const write of writes) {
    try {
      const result = await writeSoloValues([write], now.by, reason, groupId)
      if (result.failed)
        failed.push(`${write.address} (${result.failed.error})`)
    } catch (error) {
      mixingLogger.error('A solo not put back', {
        address: write.address,
        error: String(error),
      })
      failed.push(`${write.address} (${String(error)})`)
    }
  }
  if (failed.length > 0) {
    mixingLogger.warn('Solos not all put back: the listen stays on', {
      failed,
    })
  } else {
    setCurrentListen(null)
    deleteListen(now.consoleId)
    mixingLogger.info('Listen ended', { strip: now.label })
  }
  emitMixingEvent({ type: 'listen' })
  return { restoreFailed: failed }
}
