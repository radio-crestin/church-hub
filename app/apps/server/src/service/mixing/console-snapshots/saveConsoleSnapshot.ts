import { consoleMixerRef } from './consoleMixerRef'
import { consoleSnapshotSession } from './consoleSnapshotSession'
import { renameConsoleSnapshot, snapshotName } from './renameConsoleSnapshot'
import type { ConsoleSnapshotWrite } from './types'
import { writeSnapshotCommand } from './writeSnapshotCommand'
import { MixingInputError } from '../console/mixingErrors'

/**
 * Saves the live mix into the console's snapshot `slot` under `name`,
 * replacing what the slot held: only with `confirmed`, which the person
 * gave in the app's dialog.
 */
export async function saveConsoleSnapshot(
  slot: number,
  rawName: unknown,
  confirmed: boolean,
): Promise<ConsoleSnapshotWrite> {
  const session = consoleSnapshotSession(slot)
  const name = snapshotName(rawName)
  if (!confirmed) {
    throw new MixingInputError('Saving overwrites the slot: confirm it')
  }
  await writeSnapshotCommand(session, 'save', slot)
  await renameConsoleSnapshot(slot, name)
  return { slot, name, mixer: consoleMixerRef() }
}
