import { currentSession } from './consoleConnection'
import { mixParamAddress } from './mixValueAddress'
import { modelBlocks } from './modelBlocks'
import { modelParamLabels } from './modelParamLabels'
import { mixerFamily } from '../family/mixerFamily'
import type { ConsoleKind, MixValue } from '../types'

/** One of a model's numbered settings: the model it is of, what that model calls it, and its unit ("" for none). */
export interface NamedSetting {
  /** `76LA`: another model's setting of the same number is another knob. */
  model: string
  name: string
  unit: string
}

/**
 * The setting at `address` (`/ch/03/dyn/par/02`) as its model names it
 * ("Gain", dB), `modelAt` saying which model a block holds. Undefined for a
 * parameter with a name of its own, and on a mixer other than a WING, whose
 * effects the app names by what their slot holds.
 */
export function namedSetting(
  kind: ConsoleKind,
  address: string,
  modelAt: (typeAddress: string) => string | number | undefined,
): NamedSetting | undefined {
  if (mixerFamily(kind) !== 'wing') return undefined
  const { placeOf, paramsOf } = modelBlocks(kind)
  const place = placeOf(address)
  const model = place && modelAt(place.typeAddress)
  if (!place || typeof model !== 'string') return undefined
  const defs = paramsOf(place.typeAddress, model)
  const at = defs.findIndex((def) => def.index === place.index)
  const name = modelParamLabels(model, defs)[at]
  return name === undefined
    ? undefined
    : { model, name, unit: defs[at]?.unit ?? '' }
}

/** The same for a parameter of the connected console, by the model its block holds now, or `model`. */
export function namedSettingNow(
  { target, param }: Pick<MixValue, 'target' | 'param'>,
  model?: string,
): NamedSetting | undefined {
  const session = currentSession()
  if (!session || !/(?:^|\/)par\/\d+$/.test(param)) return undefined
  const { kind } = session.address
  return namedSetting(
    kind,
    mixParamAddress(kind, target, param),
    (address) => model ?? session.values.get(address),
  )
}
