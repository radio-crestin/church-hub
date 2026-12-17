import { connectedSession } from './consoleConnection'
import { flushStrips, recordValue } from './consoleSession'
import { currentValue } from './currentValue'
import { fromConsoleValue } from './fromConsoleValue'
import { mixValueAddress } from './mixValueAddress'
import type { AppliedMixValue, MixValue } from '../types'

export interface ApplyMixResult {
  applied: AppliedMixValue[]
  /** The value the console didn't take; the ones after it were not written. */
  failed: { change: MixValue; error: string } | null
}

function toConsole(change: MixValue): string | number {
  if (change.param === 'on') return change.value ? 'ON' : 'OFF'
  return change.value
}

/**
 * Writes mix values to the connected console, in order, each read back. All
 * are checked against the console first (MixingInputError, nothing written);
 * a value the console doesn't take stops the rest. Each applied value carries
 * what the console had before, for an undo. Its echo from the console is
 * known as Church Hub's own (OwnWrites), never someone else's change.
 */
export async function applyMix(changes: MixValue[]): Promise<ApplyMixResult> {
  const session = connectedSession()
  const writes = changes.map((change) => ({
    change,
    address: mixValueAddress(session.address.kind, change),
  }))
  const applied: AppliedMixValue[] = []
  try {
    for (const { change, address } of writes) {
      try {
        const before = await currentValue(session, address)
        session.ownWrites.announce([address])
        const written = await session.driver.setParameter(
          address,
          toConsole(change),
        )
        session.ownWrites.confirm(address, written.value)
        recordValue(session, written)
        applied.push({
          change,
          before: fromConsoleValue(change.param, before),
          after: fromConsoleValue(change.param, written.value),
        })
      } catch (error) {
        return { applied, failed: { change, error: String(error) } }
      }
    }
    return { applied, failed: null }
  } finally {
    flushStrips(session)
  }
}
