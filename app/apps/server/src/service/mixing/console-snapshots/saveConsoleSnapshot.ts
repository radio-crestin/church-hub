import { consoleSnapshotSession } from './consoleSnapshotSession'
import { renameConsoleSnapshot, snapshotName } from './renameConsoleSnapshot'
import type { ConsoleSnapshotWrite } from './types'
import { writeSnapshotCommand } from './writeSnapshotCommand'
import { MixingInputError } from '../console/mixingErrors'
import { activeMixer } from '../mixers/activeMixer'
import type { MixWriter } from '../tools/types'

/**
 * Saves the live mix into the console's snapshot `slot` under `name`,
 * replacing what the slot held: only with `confirmed`, which the person
 * gave in the app's dialog (or an agent's call). The console keeps no copy of
 * what the slot held and can't hand one over without loading it, so saving
 * over a slot can't be undone; its new name is logged.
 */
export async function saveConsoleSnapshot(
  slot: number,
  rawName: unknown,
  confirmed: boolean,
  writer: MixWriter,
): Promise<ConsoleSnapshotWrite> {
  const session = consoleSnapshotSession(slot)
  const name = snapshotName(rawName)
  if (!confirmed) {
    throw new MixingInputError('Saving overwrites the slot: confirm it')
  }
  await writeSnapshotCommand(session, 'save', slot)
  await renameConsoleSnapshot(slot, name, writer)
  return { slot, name, mixer: activeMixer() }
}
