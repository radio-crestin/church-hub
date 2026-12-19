import { consoleSnapshotSession, pad2 } from './consoleSnapshotSession'
import type { ConsoleSnapshotWrite } from './types'
import { applyTracked } from '../changes/applyTracked'
import { MixingInputError } from '../console/mixingErrors'
import { activeMixer } from '../mixers/activeMixer'
import type { MixWriter } from '../tools/types'

/** The X Air keeps a snapshot's name to this many characters. */
const NAME_MAX = 31

/** A snapshot's name as the console can keep it; throws MixingInputError when there is none. */
export function snapshotName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim().slice(0, NAME_MAX) : ''
  if (!name) throw new MixingInputError('`name` names the snapshot')
  return name
}

/** Names the console's snapshot `slot`: logged, so Undo puts the old name back. */
export async function renameConsoleSnapshot(
  slot: number,
  rawName: unknown,
  writer: MixWriter,
): Promise<ConsoleSnapshotWrite> {
  consoleSnapshotSession(slot)
  const name = snapshotName(rawName)
  await applyTracked({
    ...writer,
    changes: [
      {
        target: { kind: 'console' },
        param: `/-snap/${pad2(slot)}/name`,
        value: name,
      },
    ],
  })
  return { slot, name, mixer: activeMixer() }
}
