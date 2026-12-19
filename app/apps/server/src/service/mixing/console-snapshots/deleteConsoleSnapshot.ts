import { consoleSnapshotSession } from './consoleSnapshotSession'
import type { ConsoleSnapshotWrite } from './types'
import { writeSnapshotCommand } from './writeSnapshotCommand'
import { MixingInputError } from '../console/mixingErrors'
import { activeMixer } from '../mixers/activeMixer'

/** Empties the console's snapshot `slot`: only with `confirmed` (it can't be undone). */
export async function deleteConsoleSnapshot(
  slot: number,
  confirmed: boolean,
): Promise<ConsoleSnapshotWrite> {
  const session = consoleSnapshotSession(slot)
  if (!confirmed) {
    throw new MixingInputError(
      'Deleting a snapshot can’t be undone: confirm it',
    )
  }
  await writeSnapshotCommand(session, 'delete', slot)
  return { slot, name: '', mixer: activeMixer() }
}
