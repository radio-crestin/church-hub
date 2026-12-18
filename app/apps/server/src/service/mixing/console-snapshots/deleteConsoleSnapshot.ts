import { consoleMixerRef } from './consoleMixerRef'
import { consoleSnapshotSession } from './consoleSnapshotSession'
import type { ConsoleSnapshotWrite } from './types'
import { writeSnapshotCommand } from './writeSnapshotCommand'
import { MixingInputError } from '../console/mixingErrors'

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
  return { slot, name: '', mixer: consoleMixerRef() }
}
