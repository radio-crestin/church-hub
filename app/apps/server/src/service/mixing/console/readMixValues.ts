import { connectedSession } from './consoleConnection'
import { parameterMeta } from './consoleParameters'
import { currentValue } from './currentValue'
import { loggedValue } from './loggedValue'
import { mixParamAddress } from './mixValueAddress'
import type { MixParamValue, MixValue } from '../types'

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
    const raw = await currentValue(session, address)
    values.push(
      loggedValue(session, address, parameterMeta(kind, address), raw),
    )
  }
  return values
}
