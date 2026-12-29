import { randomUUID } from 'node:crypto'

import { sceneValues } from './sceneValues'
import { getUserById } from '../../users/users'
import { upsertChange } from '../changes/log/upsertChange'
import { type ConsoleSession, recordValue } from '../console/consoleSession'
import { emitMixingEvent } from '../mixingEvents'
import { diffLines } from '../scenes/diffLines'
import { readConsoleScene } from '../scenes/readConsoleScene'
import { insertScene } from '../scenes/upsertScene'
import type { MixWriter } from '../tools/types'

export interface ConsoleRewrite {
  /** The change group (null when the console's state stayed as it was). */
  groupId: string | null
  /** How many parameters it changed. */
  changed: number
  /** The backup kept just before (Scenes › Backups). */
  backupId: number
}

/**
 * A console command that rewrites its whole state (load a snapshot,
 * initialise): keeps a backup of the live mix first, runs it, then logs
 * what changed as one change group (`reason`), so one Undo puts the mix
 * back. The console's echoes are known as Church Hub's own, so they aren't
 * logged twice.
 */
export async function rewriteConsole(
  session: ConsoleSession,
  input: {
    backupName: string
    reason: string
    writer: Pick<MixWriter, 'source' | 'userId' | 'agent'>
    run: () => Promise<void>
  },
): Promise<ConsoleRewrite> {
  const before = await readConsoleScene()
  const backup = insertScene({
    kind: 'backup',
    origin: 'manual',
    consoleId: before.consoleId,
    family: before.family,
    name: input.backupName,
    lines: before.lines,
    missing: before.missing,
  })
  session.ownWrites.announce([
    ...sceneValues(before.lines, before.family).keys(),
  ])
  await input.run()
  const after = await readConsoleScene()

  const values = sceneValues(after.lines, after.family)
  const entries = diffLines(before.lines, after.lines, before.family)
  const groupId = entries.length > 0 ? randomUUID() : null
  const userId = input.writer.userId ?? null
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
      source: input.writer.source,
      reason: input.reason,
      change: { target: entry.target, param: entry.param, value: entry.after },
      setting: entry.setting,
      before: entry.before,
      after: entry.after,
      status: 'applied',
      skipReason: null,
      undoOf: null,
      user,
      agent: input.writer.agent ?? null,
    })
  }
  emitMixingEvent({ type: 'changes' })
  return { groupId, changed: entries.length, backupId: backup.id }
}
