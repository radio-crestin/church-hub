import { consoleParameters } from './consoleParameters'
import type { ConsoleSession } from './consoleSession'
import { knownValue } from './knownValue'
import { modelBlocks, parAddress } from './modelBlocks'
import { modelParamValue } from './modelParamInfos'
import { fromConsoleValue } from './paramValue'
import { readOwn } from './readOwn'
import type { MixParamValue } from '../types'

export interface ModelSetting {
  address: string
  /** As the change log keeps it: in the units of the model it was read for. */
  value: MixParamValue
}

/**
 * The settings of `model` in the block whose model is at `typeAddress`, as
 * the console has them (asked where not known): what loading another one
 * resets, kept so an undo puts them back. Empty for another address, and on
 * an X32, whose effects' settings mean nothing without their effect.
 */
export async function modelSettings(
  session: ConsoleSession,
  typeAddress: string,
  model: string,
): Promise<ModelSetting[]> {
  const { kind } = session.address
  const { holdsModel, paramsOf, namedModelOf } = modelBlocks(kind)
  if (!holdsModel(typeAddress)) return []
  const valueAt = async (address: string) =>
    knownValue(session, address) ?? (await readOwn(session, address))
  const settings: ModelSetting[] = []
  for (const def of paramsOf(typeAddress, model)) {
    const address = parAddress(typeAddress, def.index)
    const value = modelParamValue(def, await valueAt(address))
    if (value !== null) settings.push({ address, value })
  }
  const node = typeAddress.slice(0, typeAddress.lastIndexOf('/') + 1)
  for (const meta of consoleParameters(kind)) {
    if (!meta.address.startsWith(node)) continue
    const named = namedModelOf(meta.address)
    if (named?.typeAddress !== typeAddress || named.model !== model) continue
    const value = fromConsoleValue(meta, await valueAt(meta.address))
    settings.push({ address: meta.address, value })
  }
  return settings
}
