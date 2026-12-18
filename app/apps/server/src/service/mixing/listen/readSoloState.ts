import { soloSwitchAddress, soloSwitches } from '@church-hub/mixer-osc'

import { soloModelOf } from './soloModelOf'
import { SOLO_SETTING_ADDRESSES } from './soloSettingAddresses'
import type { SoloState } from './types'
import type { ConsoleSession } from '../console/consoleSession'
import { readConsoleValues } from '../console/readStripValues'

/** Every solo switch and solo setting as the console has them now, in one scene read. */
export async function readSoloState(
  session: ConsoleSession,
): Promise<SoloState> {
  const kind = session.address.kind
  const switches = soloSwitches(soloModelOf(kind)).map((s) =>
    soloSwitchAddress(s.sw),
  )
  const values = await readConsoleValues(session.driver, kind, [
    ...switches,
    ...SOLO_SETTING_ADDRESSES,
  ])
  const pick = (addresses: readonly string[]) =>
    addresses.flatMap((address) => {
      const value = values.get(address)
      return value === undefined ? [] : [{ address, value }]
    })
  return { switches: pick(switches), settings: pick(SOLO_SETTING_ADDRESSES) }
}
