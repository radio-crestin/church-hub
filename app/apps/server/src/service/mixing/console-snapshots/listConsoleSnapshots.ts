import { consoleMixerRef } from './consoleMixerRef'
import {
  CONSOLE_SNAPSHOT_SLOTS,
  consoleSnapshotSession,
  pad2,
} from './consoleSnapshotSession'
import { readSnapshotText } from './readSnapshotText'
import type { ConsoleSnapshotSlot, ConsoleSnapshots } from './types'

/** Asked this many at a time: one burst per row of slots, not 129 round trips in a row. */
const AT_ONCE = 16

/**
 * The console's 64 snapshot slots (name and recall scope; an empty name is
 * an empty slot) and the one loaded last. Read when asked, never polled.
 */
export async function listConsoleSnapshots(): Promise<ConsoleSnapshots> {
  const session = consoleSnapshotSession()
  const slots: ConsoleSnapshotSlot[] = []
  for (let first = 1; first <= CONSOLE_SNAPSHOT_SLOTS; first += AT_ONCE) {
    const numbers = Array.from({ length: AT_ONCE }, (_, i) => first + i)
    slots.push(
      ...(await Promise.all(
        numbers.map(async (slot) => ({
          slot,
          name: await readSnapshotText(session, `/-snap/${pad2(slot)}/name`),
          scope: await readSnapshotText(session, `/-snap/${pad2(slot)}/scope`),
        })),
      )),
    )
  }
  const index = Number(await readSnapshotText(session, '/-snap/index'))
  const loaded = slots.find((s) => s.slot === index)
  return {
    slots,
    lastLoaded: loaded
      ? {
          slot: index,
          name: (await readSnapshotText(session, '/-snap/name')) || loaded.name,
        }
      : null,
    mixer: consoleMixerRef(),
  }
}
