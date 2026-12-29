import type { FxParamDef } from '@church-hub/mixer-osc'

import type { ConsoleSession } from './consoleSession'
import { modelBlocks } from './modelBlocks'

/**
 * A numbered parameter's definition in the model its block holds now
 * ("Decay", 0.2 to 5 s); undefined for any other address, or while the
 * model isn't known.
 */
export function modelParamDef(
  session: ConsoleSession,
  address: string,
): FxParamDef | undefined {
  const { placeOf, paramsOf } = modelBlocks(session.address.kind)
  const place = placeOf(address)
  if (!place) return undefined
  const model = session.values.get(place.typeAddress)
  return typeof model === 'string'
    ? paramsOf(place.typeAddress, model)[place.index - 1]
    : undefined
}
