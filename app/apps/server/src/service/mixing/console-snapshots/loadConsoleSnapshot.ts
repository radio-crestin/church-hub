import { consoleSnapshotSession, pad2 } from './consoleSnapshotSession'
import { readSnapshotText } from './readSnapshotText'
import { rewriteConsole } from './rewriteConsole'
import type { ConsoleSnapshotLoad } from './types'
import { writeSnapshotCommand } from './writeSnapshotCommand'
import { inConsoleTurn } from '../changes/consoleTurn'
import { MixingInputError } from '../console/mixingErrors'
import { mixingLogger } from '../logger'
import { activeMixer } from '../mixers/activeMixer'
import type { MixWriter } from '../tools/types'

/** The reason a load's changes are logged with: `console-snapshot:<slot>:<name>`. */
export const CONSOLE_SNAPSHOT_REASON = 'console-snapshot:'
/** How long to wait for the console to say the slot is loaded. */
const LOADED_TRIES = 20
const LOADED_EVERY_MS = 100

/** Waits until the console reports `slot` as the snapshot loaded last; goes on after a bounded wait. */
async function untilLoaded(
  read: () => Promise<string>,
  slot: number,
): Promise<void> {
  for (let i = 0; i < LOADED_TRIES; i++) {
    if (Number(await read()) === slot) return
    await new Promise((resolve) => setTimeout(resolve, LOADED_EVERY_MS))
  }
  mixingLogger.warn('The console did not report the snapshot as loaded', {
    slot,
  })
}

/**
 * Loads the console's own snapshot `slot`: keeps a backup of the live mix
 * first, has the console load it, then logs what it changed as one change
 * group (the person's or the agent's), so one Undo puts the mix back. The console's echoes
 * of the load are known as Church Hub's own, so they aren't logged twice.
 */
export function loadConsoleSnapshot(
  slot: number,
  writer: Pick<MixWriter, 'source' | 'userId' | 'agent'>,
): Promise<ConsoleSnapshotLoad> {
  return inConsoleTurn(async () => {
    const session = consoleSnapshotSession(slot)
    const read = (address: string) => readSnapshotText(session, address)
    const name = await read(`/-snap/${pad2(slot)}/name`)
    if (!name) throw new MixingInputError(`Slot ${slot} is empty`)

    const { groupId, changed, backupId } = await rewriteConsole(session, {
      backupName: `Before console snapshot ${slot}: ${name}`,
      reason: `${CONSOLE_SNAPSHOT_REASON}${slot}:${name}`,
      writer,
      run: async () => {
        await writeSnapshotCommand(session, 'load', slot)
        await untilLoaded(() => read('/-snap/index'), slot)
      },
    })
    return {
      slot,
      name,
      groupId,
      changed,
      backupId,
      mixer: activeMixer(),
    }
  })
}
