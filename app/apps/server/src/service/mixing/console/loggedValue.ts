import type { ParameterMetadata } from '@church-hub/mixer-osc'

import type { ConsoleSession } from './consoleSession'
import { modelParamDef } from './modelParamDef'
import { modelParamValue } from './modelParamInfos'
import { fromConsoleValue } from './paramValue'
import type { MixParamValue } from '../types'

/**
 * A value the console has, as the change log keeps it. A model's
 * setting is in the units of the one its block holds (a choice as its word,
 * "1/4"), which the catalogue's placeholder for it can't say; anything else
 * goes by its catalogue entry.
 */
export function loggedValue(
  session: ConsoleSession,
  address: string,
  meta: ParameterMetadata | undefined,
  raw: string | number,
): MixParamValue {
  const def = modelParamDef(session, address)
  const value = def ? modelParamValue(def, raw) : null
  return value ?? fromConsoleValue(meta, raw)
}
