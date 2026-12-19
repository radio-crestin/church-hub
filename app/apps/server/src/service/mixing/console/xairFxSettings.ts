import { fxParams } from '@church-hub/mixer-osc'

import type { ConsoleSession } from './consoleSession'
import { readOwn } from './readOwn'
import { fxParamValue } from './xairFxParamInfos'
import type { MixParamValue } from '../types'

const FX_TYPE = /^\/fx\/(\d)\/type$/

export interface FxSetting {
  address: string
  /** As the change log keeps it: in the units of the effect it was read for. */
  value: MixParamValue
}

/**
 * The settings of the X Air effect `type` in the slot whose type is at
 * `typeAddress`, as the console has them (asked where not known): what
 * loading another effect resets, kept so an undo puts them back. Empty on
 * another console or for another address.
 */
export async function xairFxSettings(
  session: ConsoleSession,
  typeAddress: string,
  type: string,
): Promise<FxSetting[]> {
  const slot = FX_TYPE.exec(typeAddress)?.[1]
  if (session.address.kind !== 'xair' || slot === undefined) return []
  const settings: FxSetting[] = []
  for (const def of fxParams(type)) {
    const address = `/fx/${slot}/par/${String(def.index).padStart(2, '0')}`
    const raw = session.values.get(address) ?? (await readOwn(session, address))
    const value = fxParamValue(def, raw)
    if (value !== null) settings.push({ address, value })
  }
  return settings
}
