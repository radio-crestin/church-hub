import { connectedSession } from './consoleConnection'
import { currentValue } from './currentValue'
import { fromConsoleValue } from './fromConsoleValue'
import { mixValueAddress } from './mixValueAddress'
import type { MixParamValue, MixValue } from '../types'

/**
 * What the console has now for each change's parameter. Checks every change
 * first, as applyMix does (MixingInputError, MixingNotConnectedError).
 */
export async function readMixValues(
  changes: MixValue[],
): Promise<MixParamValue[]> {
  const session = connectedSession()
  const addresses = changes.map((change) =>
    mixValueAddress(session.address.kind, change),
  )
  const values: MixParamValue[] = []
  for (const [i, change] of changes.entries()) {
    const raw = await currentValue(session, addresses[i] as string)
    values.push(fromConsoleValue(change.param, raw))
  }
  return values
}
