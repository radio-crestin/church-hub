import { fxParam, type ParameterMetadata } from '@church-hub/mixer-osc'

import type { ConsoleSession } from './consoleSession'
import { fromConsoleValue } from './paramValue'
import { fxParamValue } from './xairFxParamInfos'
import type { MixParamValue } from '../types'

const FX_PAR = /^\/fx\/(\d)\/par\/(\d{2})$/

/**
 * A value the console has, as the change log keeps it. An X Air effect's
 * setting is in the units of the effect its slot holds (a choice as its word,
 * "1/4"), which the catalogue's placeholder for it can't say; anything else
 * goes by its catalogue entry.
 */
export function loggedValue(
  session: ConsoleSession,
  address: string,
  meta: ParameterMetadata | undefined,
  raw: string | number,
): MixParamValue {
  const fx = FX_PAR.exec(address)
  if (session.address.kind === 'xair' && fx?.[1] && fx[2]) {
    const type = session.values.get(`/fx/${fx[1]}/type`)
    const def =
      typeof type === 'string' ? fxParam(type, Number(fx[2])) : undefined
    const value = def ? fxParamValue(def, raw) : null
    if (value !== null) return value
  }
  return fromConsoleValue(meta, raw)
}
