import { soloSwitchAddress } from '@church-hub/mixer-osc'

import { checkListenSafe } from './checkListenSafe'
import { currentListen, setCurrentListen } from './currentListen'
import { listenModeAddress } from './listenModeAddress'
import { readSoloState } from './readSoloState'
import { soloSwitchOfStrip } from './soloSwitchOfStrip'
import { upsertListen } from './store/upsertListen'
import type { Listener, ListenMode, ListenSession } from './types'
import { connectedSession } from '../console/consoleConnection'
import { readConsoleValues } from '../console/readStripValues'
import { writeOwnValue } from '../console/writeOwnValue'
import { activeConsoleId } from '../hostfx/slots/activeConsoleId'
import { mixingLogger } from '../logger'
import { emitMixingEvent } from '../mixingEvents'
import { activeSoloLoop } from '../soloLoop/activeSoloLoop'
import { soloLoopAddresses } from '../soloLoop/soloLoopAddresses'
import { soloLoopChannels } from '../soloLoop/soloLoopChannels'

/**
 * Listens to one strip on the phones: solos it alone (the console's other
 * solos are cleared and remembered), PFL or AFL when asked. A listen moved to
 * another strip keeps the solos remembered from the first; endListen puts
 * them back. The listen is kept for its console, so a reconnect or a restart
 * still ends it. Refuses what would feed the solo loop into itself. Runs in
 * the console's turn (startListen, listenThroughLoop): two at once would take
 * the first one's solo for the person's own.
 */
export async function beginListen(
  strip: string,
  mode: ListenMode | null,
  by: Listener,
): Promise<ListenSession> {
  const session = connectedSession()
  const kind = session.address.kind
  const sw = soloSwitchOfStrip(kind, strip)
  const loop = activeSoloLoop()
  const channels = soloLoopChannels(loop)
  if (channels.length > 0) {
    const values = await readConsoleValues(
      session.driver,
      kind,
      soloLoopAddresses(kind, channels),
    )
    checkListenSafe((address) => values.get(address), kind, loop, sw)
  }
  const was = currentListen()
  const saved = was?.saved ?? (await readSoloState(session))
  const modeAddress = listenModeAddress(sw)
  const listen: ListenSession = {
    consoleId: activeConsoleId(),
    id: crypto.randomUUID(),
    session,
    strip: (sw.address ?? strip).replace(/^\//, ''),
    label: sw.label,
    soloSwitch: sw.sw,
    mode,
    modeAddress,
    since: Date.now(),
    by,
    saved,
  }
  // Kept before the first write: a console that stops taking values midway still gets its solos back.
  const { session: _, ...kept } = listen
  upsertListen(kept)
  setCurrentListen(listen)
  // A write the console refused leaves the listen on: ending it puts the solos back.
  try {
    const write = (address: string, value: string | number) =>
      writeOwnValue(session, address, value)
    if (was) {
      await write(soloSwitchAddress(was.soloSwitch), 'OFF')
      const setting = was.saved.settings.find(
        (s) => s.address === was.modeAddress,
      )
      if (was.mode && setting) {
        await write(setting.address, setting.value)
      }
    } else {
      // X Air solos add up: the others go, and come back when the listen ends.
      for (const s of saved.switches) {
        if (s.value === 'ON') await write(s.address, 'OFF')
      }
    }
    if (mode && modeAddress) {
      await write(modeAddress, mode.toUpperCase())
    }
    await write(soloSwitchAddress(sw.sw), 'ON')
  } finally {
    emitMixingEvent({ type: 'listen' })
  }
  mixingLogger.info('Listening', { strip: sw.label, mode })
  return listen
}
