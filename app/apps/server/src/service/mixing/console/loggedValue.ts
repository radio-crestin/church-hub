import type { ParameterMetadata } from '@church-hub/mixer-osc'

import type { ConsoleSession } from './consoleSession'
import { fromConsoleValue } from './paramValue'
import { xairFxParamDef } from './xairFxParamDef'
import { fxParamValue } from './xairFxParamInfos'
import type { MixParamValue } from '../types'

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
  const def = xairFxParamDef(session, address)
  const value = def ? fxParamValue(def, raw) : null
  return value ?? fromConsoleValue(meta, raw)
}
