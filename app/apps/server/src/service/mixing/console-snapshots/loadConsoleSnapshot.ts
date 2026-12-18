import { randomUUID } from 'node:crypto'

import { consoleMixerRef } from './consoleMixerRef'
import { consoleSnapshotSession, pad2 } from './consoleSnapshotSession'
import { readSnapshotText } from './readSnapshotText'
import { sceneValues } from './sceneValues'
import type { ConsoleSnapshotLoad } from './types'
import { writeSnapshotCommand } from './writeSnapshotCommand'
import { getUserById } from '../../users/users'
import { inConsoleTurn } from '../changes/consoleTurn'
import { upsertChange } from '../changes/log/upsertChange'
import { recordValue } from '../console/consoleSession'
import { MixingInputError } from '../console/mixingErrors'
import { mixingLogger } from '../logger'
import { emitMixingEvent } from '../mixingEvents'
import { diffLines } from '../scenes/diffLines'
import { readConsoleScene } from '../scenes/readConsoleScene'
import { insertScene } from '../scenes/upsertScene'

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
 * group (the person's), so one Undo puts the mix back. The console's echoes
 * of the load are known as Church Hub's own, so they aren't logged twice.
 */
export function loadConsoleSnapshot(
  slot: number,
  userId: number | null,
): Promise<ConsoleSnapshotLoad> {
  return inConsoleTurn(async () => {
    const session = consoleSnapshotSession(slot)
    const read = (address: string) => readSnapshotText(session, address)
    const name = await read(`/-snap/${pad2(slot)}/name`)
    if (!name) throw new MixingInputError(`Slot ${slot} is empty`)

    const before = await readConsoleScene()
    const backup = insertScene({
      kind: 'backup',
      origin: 'manual',
      consoleId: before.consoleId,
      family: before.family,
      name: `Before console snapshot ${slot}: ${name}`,
      lines: before.lines,
      missing: before.missing,
    })
    session.ownWrites.announce([
      ...sceneValues(before.lines, before.family).keys(),
    ])
    await writeSnapshotCommand(session, 'load', slot)
    await untilLoaded(() => read('/-snap/index'), slot)
    const after = await readConsoleScene()

    const values = sceneValues(after.lines, after.family)
    const entries = diffLines(before.lines, after.lines, before.family)
    const groupId = entries.length > 0 ? randomUUID() : null
    const user =
      userId === null
        ? null
        : { id: userId, name: getUserById(userId)?.name ?? null }
    for (const entry of entries) {
      const value = entry.address && values.get(entry.address)
      if (entry.address && value !== undefined) {
        session.ownWrites.confirm(entry.address, value)
        recordValue(session, { address: entry.address, value })
      }
      if (!groupId || entry.after === null) continue
      upsertChange({
        groupId,
        source: 'operator',
        reason: `${CONSOLE_SNAPSHOT_REASON}${slot}:${name}`,
        change: {
          target: entry.target,
          param: entry.param,
          value: entry.after,
        },
        before: entry.before,
        after: entry.after,
        status: 'applied',
        skipReason: null,
        undoOf: null,
        user,
        agent: null,
      })
    }
    emitMixingEvent({ type: 'changes' })
    return {
      slot,
      name,
      groupId,
      changed: entries.length,
      backupId: backup.id,
      mixer: consoleMixerRef(),
    }
  })
}
