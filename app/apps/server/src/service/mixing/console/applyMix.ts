import { connectedSession } from './consoleConnection'
import { consoleResets } from './consoleResets'
import { flushStrips, recordValue } from './consoleSession'
import { emitConsoleValue } from './consoleValueListeners'
import { currentValue } from './currentValue'
import { loggedValue } from './loggedValue'
import { resolveMixValue } from './resolveMixValue'
import type { AppliedMixValue, MixValue } from '../types'

export interface ApplyMixResult {
  applied: AppliedMixValue[]
  /** The value the console didn't take; the ones after it were not written. */
  failed: { change: MixValue; error: string } | null
}

/**
 * Writes mix values to the connected console, in order, each read back, as
 * one write batch (the practice mixer saves its scene once, not per value). All
 * are checked against the console first (MixingInputError, nothing written);
 * a value the console doesn't take stops the rest. Each applied value carries
 * its parameter by its one name and what the console had before, for an
 * undo. Its echo from the console is known as Church Hub's own (OwnWrites),
 * never someone else's change, and so are the values the console resets
 * because of it as it takes it (consoleResets: a new effect's defaults).
 */
export async function applyMix(changes: MixValue[]): Promise<ApplyMixResult> {
  const session = connectedSession()
  const writes = changes.map((change) =>
    resolveMixValue(session.address.kind, change),
  )
  const applied: AppliedMixValue[] = []
  try {
    return await session.driver.writeBatch(async () => {
      for (const { change, address, meta, wire } of writes) {
        try {
          const before = await currentValue(session, address)
          const resets = consoleResets(address)
          session.ownWrites.announce([address, ...resets])
          const written = await session.driver.setParameter(address, wire)
          session.ownWrites.confirm(address, written.value)
          session.ownWrites.settle(resets)
          recordValue(session, written)
          emitConsoleValue({ address, value: written.value, own: true })
          applied.push({
            change,
            before: loggedValue(session, address, meta, before),
            after: loggedValue(session, address, meta, written.value),
          })
        } catch (error) {
          return { applied, failed: { change, error: String(error) } }
        }
      }
      return { applied, failed: null }
    })
  } finally {
    flushStrips(session)
  }
}
