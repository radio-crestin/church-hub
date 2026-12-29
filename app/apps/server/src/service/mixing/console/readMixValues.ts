import { connectedSession } from './consoleConnection'
import { parameterMeta } from './consoleParameters'
import { currentValue } from './currentValue'
import { loggedValue } from './loggedValue'
import { mixParamAddress } from './mixValueAddress'
import { modelBlocks } from './modelBlocks'
import type { ConsoleKind, MixParamValue, MixValue } from '../types'

function belongsToModel(kind: ConsoleKind, address: string): boolean {
  const { placeOf, namedModelOf } = modelBlocks(kind)
  return placeOf(address) !== null || namedModelOf(address) !== null
}

/**
 * What the console has now for each change's parameter, as the change log
 * keeps it (an X Air effect's choice as its word), so an undo compares like
 * with like. Checks every change first, as applyMix does (MixingInputError,
 * MixingNotConnectedError).
 */
export async function readMixValues(
  changes: Pick<MixValue, 'target' | 'param'>[],
): Promise<MixParamValue[]> {
  const session = connectedSession()
  const kind = session.address.kind
  const addresses = changes.map((change) =>
    mixParamAddress(kind, change.target, change.param),
  )
  const values: MixParamValue[] = []
  for (const address of addresses) {
    const raw = await currentValue(session, address).catch((error) => {
      // A setting of a model the block doesn't hold now has no value to compare with.
      if (!belongsToModel(kind, address)) throw error
      return null
    })
    values.push(
      raw === null
        ? ''
        : loggedValue(session, address, parameterMeta(kind, address), raw),
    )
  }
  return values
}
