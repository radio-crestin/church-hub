import { soloSwitchAddress } from '@church-hub/mixer-osc'

import { checkListenSafe } from './checkListenSafe'
import { currentListen, setCurrentListen } from './currentListen'
import { listenModeAddress } from './listenModeAddress'
import { readSoloState } from './readSoloState'
import { soloSwitchOfStrip } from './soloSwitchOfStrip'
import { upsertListen } from './store/upsertListen'
import type { Listener, ListenMode, ListenSession } from './types'
import { writeSoloValues } from './writeSoloValues'
import type { Permission } from '../../users'
import { connectedSession } from '../console/consoleConnection'
import { MixingConflictError } from '../console/mixingErrors'
import { readConsoleValues } from '../console/readStripValues'
import { requireSetupPermission } from '../console/requireSetupPermission'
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
 * the first one's solo for the person's own. Its writes are one change-log
 * group (writeSoloValues); PFL / AFL is the console's solo setting, so asking
 * for it needs `mixing.setup`.
 */
export async function beginListen(
  strip: string,
  mode: ListenMode | null,
  by: Listener,
  permissions: readonly Permission[],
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
  const modeAddress = listenModeAddress(sw, kind)
  if (mode && modeAddress) {
    requireSetupPermission(
      [{ target: { kind: 'console' }, param: modeAddress }],
      permissions,
    )
  }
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
  const writes: { address: string; value: string | number }[] = []
  if (was) {
    writes.push({ address: soloSwitchAddress(was.soloSwitch), value: 'OFF' })
    const setting = was.saved.settings.find(
      (s) => s.address === was.modeAddress,
    )
    if (was.mode && setting) writes.push(setting)
  } else {
    // X Air solos add up: the others go, and come back when the listen ends.
    for (const s of saved.switches) {
      if (s.value === 'ON') writes.push({ address: s.address, value: 'OFF' })
    }
  }
  if (mode && modeAddress) {
    writes.push({ address: modeAddress, value: mode.toUpperCase() })
  }
  writes.push({ address: soloSwitchAddress(sw.sw), value: 'ON' })
  // A write the console refused leaves the listen on: ending it puts the solos back.
  try {
    const { failed } = await writeSoloValues(writes, by, `Listen: ${sw.label}`)
    if (failed) {
      throw new MixingConflictError(
        `The console didn't take ${failed.change.param}: ${failed.error}`,
      )
    }
  } finally {
    emitMixingEvent({ type: 'listen' })
  }
  mixingLogger.info('Listening', { strip: sw.label, mode })
  return listen
}
