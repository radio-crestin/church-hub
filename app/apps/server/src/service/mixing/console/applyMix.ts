import { connectedSession } from './consoleConnection'
import { parameterMeta } from './consoleParameters'
import { consoleResets } from './consoleResets'
import { type ConsoleSession, flushStrips, recordValue } from './consoleSession'
import { emitConsoleValue } from './consoleValueListeners'
import { currentValue } from './currentValue'
import { fxChoiceWire } from './fxChoiceWire'
import { loggedValue } from './loggedValue'
import { mixParamOfAddress } from './mixParamOfAddress'
import { readOwn } from './readOwn'
import { resolveMixValue } from './resolveMixValue'
import { type FxSetting, xairFxSettings } from './xairFxSettings'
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
 * Loading another effect into an X Air slot also logs the settings it
 * resets, from the old effect's to the new one's, so an undo puts the old
 * effect back as it was set.
 */
export async function applyMix(changes: MixValue[]): Promise<ApplyMixResult> {
  const session = connectedSession()
  const writes = changes.map((change) =>
    resolveMixValue(session.address.kind, change),
  )
  const applied: AppliedMixValue[] = []
  try {
    return await session.driver.writeBatch(async () => {
      for (const [asked, { change, address, meta, wire }] of writes.entries()) {
        try {
          const before = await currentValue(session, address)
          const retyped = String(before) !== String(wire)
          const resets = retyped ? consoleResets(address) : []
          const settings = resets.length
            ? await xairFxSettings(session, address, String(before))
            : []
          const value = fxChoiceWire(session, address, wire)
          session.ownWrites.announce([address, ...resets])
          const written = await session.driver
            .setParameter(address, value)
            .finally(() => session.ownWrites.settle([address, ...resets]))
          session.ownWrites.confirm(address, written.value)
          recordValue(session, written)
          emitConsoleValue({ address, value: written.value, own: true })
          applied.push({
            change,
            asked,
            before: loggedValue(session, address, meta, before),
            after: loggedValue(session, address, meta, written.value),
          })
          applied.push(...(await resetsOf(session, settings)))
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

/** The settings a new effect reset, each from the old effect's value to the new one's, as the console has it now. */
async function resetsOf(
  session: ConsoleSession,
  settings: FxSetting[],
): Promise<AppliedMixValue[]> {
  const resets: AppliedMixValue[] = []
  for (const { address, value: before } of settings) {
    const meta = parameterMeta(session.address.kind, address)
    const after = loggedValue(
      session,
      address,
      meta,
      await readOwn(session, address),
    )
    resets.push({
      change: { ...mixParamOfAddress(address), value: after },
      asked: null,
      before,
      after,
    })
  }
  return resets
}
