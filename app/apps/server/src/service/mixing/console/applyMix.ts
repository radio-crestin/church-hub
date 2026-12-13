import { connectedSession } from './consoleConnection'
import { type ConsoleSession, flushStrips, recordValue } from './consoleSession'
import { mixValueAddress } from './mixValueAddress'
import type { AppliedMixValue, MixValue } from '../types'

export interface ApplyMixResult {
  applied: AppliedMixValue[]
  /** The value the console didn't take; the ones after it were not written. */
  failed: { change: MixValue; error: string } | null
}

const toConsole = (change: MixValue) =>
  change.param === 'on' ? (change.value ? 'ON' : 'OFF') : change.value

const fromConsole = (param: MixValue['param'], value: string | number) =>
  param === 'on' ? value === 'ON' : Number(value)

async function currentValue(session: ConsoleSession, address: string) {
  const known = session.values.get(address)
  if (known !== undefined) return known
  return (await session.driver.getParameter(address)).value
}

/**
 * Writes mix values to the connected console, in order, each read back. All
 * are checked against the console first (MixingInputError, nothing written);
 * a value the console doesn't take stops the rest. Each applied value carries
 * what the console had before, for an undo.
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
        const written = await session.driver.setParameter(
          address,
          toConsole(change),
        )
        recordValue(session, written)
        applied.push({
          change,
          before: fromConsole(change.param, before),
          after: fromConsole(change.param, written.value),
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
