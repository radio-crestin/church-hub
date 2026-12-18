import { soloSwitchAddress } from '@church-hub/mixer-osc'

import { checkListenSafe } from './checkListenSafe'
import { currentListen, setCurrentListen } from './currentListen'
import { listenModeAddress } from './listenModeAddress'
import { listenStatus } from './listenStatus'
import { readSoloState } from './readSoloState'
import { soloSwitchOfStrip } from './soloSwitchOfStrip'
import type { Listener, ListenMode, ListenStatus } from './types'
import { connectedSession } from '../console/consoleConnection'
import { readConsoleValues } from '../console/readStripValues'
import { writeOwnValue } from '../console/writeOwnValue'
import { mixingLogger } from '../logger'
import { emitMixingEvent } from '../mixingEvents'
import { activeSoloLoop } from '../soloLoop/activeSoloLoop'
import { soloLoopAddresses } from '../soloLoop/soloLoopAddresses'
import { soloLoopChannels } from '../soloLoop/soloLoopChannels'

/**
 * Listens to one strip on the phones: solos it alone (the console's other
 * solos are cleared and remembered), PFL or AFL when asked. A listen moved to
 * another strip keeps the solos remembered from the first; stopListen puts
 * them back. Refuses what would feed the solo loop into itself.
 */
export async function startListen(
  strip: string,
  mode: ListenMode | null,
  by: Listener,
): Promise<ListenStatus> {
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
  const modeAddress = listenModeAddress(sw)
  if (mode && modeAddress) {
    await write(modeAddress, mode.toUpperCase())
  }
  await write(soloSwitchAddress(sw.sw), 'ON')
  setCurrentListen({
    session,
    strip: (sw.address ?? strip).replace(/^\//, ''),
    label: sw.label,
    soloSwitch: sw.sw,
    mode,
    modeAddress,
    since: Date.now(),
    by,
    saved,
  })
  mixingLogger.info('Listening', { strip: sw.label, mode })
  emitMixingEvent({ type: 'listen' })
  return listenStatus() as ListenStatus
}
