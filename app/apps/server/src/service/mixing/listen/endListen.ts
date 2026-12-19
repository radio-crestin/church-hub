import { soloSwitchAddress } from '@church-hub/mixer-osc'

import { setCurrentListen } from './currentListen'
import { deleteListen } from './store/deleteListen'
import type { ListenSession } from './types'
import { writeOwnValue } from '../console/writeOwnValue'
import { mixingLogger } from '../logger'
import { emitMixingEvent } from '../mixingEvents'

/**
 * Ends a listen: its own solo off first, so the phones go quiet, then every
 * solo setting and switch as the console had them before. Never throws on a
 * value the console didn't take: returns what didn't go back, and the listen
 * stays on (kept for its console) so ending it again, after a reconnect too,
 * still puts the person's solos back. Runs in the console's turn
 * (stopListen, listenThroughLoop).
 */
export async function endListen(
  now: ListenSession,
): Promise<{ restoreFailed: string[] }> {
  const failed: string[] = []
  const put = async (address: string, value: string | number) => {
    try {
      await writeOwnValue(now.session, address, value)
    } catch (error) {
      failed.push(`${address} (${String(error)})`)
    }
  }
  await put(soloSwitchAddress(now.soloSwitch), 'OFF')
  for (const s of now.saved.settings) await put(s.address, s.value)
  for (const s of now.saved.switches) {
    if (s.value === 'ON') await put(s.address, s.value)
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
