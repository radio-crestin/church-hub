import type { ConsoleSession } from './consoleSession'
import type { ConsoleValues } from './readStripValues'

/**
 * Runs a read of the console and returns what it found, but each value that
 * changed meanwhile as it is now: what the console reported, or took from
 * Church Hub, since the read began is newer than the read's own answer.
 */
export async function readKeepingChanges(
  session: ConsoleSession,
  read: () => Promise<ConsoleValues>,
): Promise<ConsoleValues> {
  const changed = new Set<string>()
  session.changedDuringReads.add(changed)
  try {
    const values = await read()
    for (const address of changed) {
      const value = session.values.get(address)
      if (value === undefined) values.delete(address)
      else values.set(address, value)
    }
    return values
  } finally {
    session.changedDuringReads.delete(changed)
  }
}
