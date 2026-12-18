import { consoleMixerRef } from './consoleMixerRef'
import { consoleSnapshotSession, pad2 } from './consoleSnapshotSession'
import type { ConsoleSnapshotWrite } from './types'
import { MixingInputError } from '../console/mixingErrors'
import { writeOwnValue } from '../console/writeOwnValue'

/** The X Air keeps a snapshot's name to this many characters. */
const NAME_MAX = 31

/** A snapshot's name as the console can keep it; throws MixingInputError when there is none. */
export function snapshotName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim().slice(0, NAME_MAX) : ''
  if (!name) throw new MixingInputError('`name` names the snapshot')
  return name
}

/** Names the console's snapshot `slot` (its memory, not the mix: nothing is logged). */
export async function renameConsoleSnapshot(
  slot: number,
  rawName: unknown,
): Promise<ConsoleSnapshotWrite> {
  const session = consoleSnapshotSession(slot)
  const name = snapshotName(rawName)
  const written = await writeOwnValue(
    session,
    `/-snap/${pad2(slot)}/name`,
    name,
  )
  return { slot, name: String(written.value), mixer: consoleMixerRef() }
}
