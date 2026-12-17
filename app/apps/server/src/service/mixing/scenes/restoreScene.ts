import { type SceneSelection, selectScene } from '@church-hub/mixer-osc'

import { diffLines } from './diffLines'
import { getScene } from './getScene'
import { readConsoleScene } from './readConsoleScene'
import type { MixDiffEntry, RestoreResult } from './types'
import { applyTracked } from '../changes/applyTracked'
import { connectedSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { resolveMixValue } from '../console/resolveMixValue'
import type { MixWriter } from '../tools/types'
import type { ConsoleKind, MixValue } from '../types'

/** The reason a restore's changes are logged with: the app shows "Restored <name>". */
export const RESTORE_REASON = 'restore:'

export interface RestoreOptions extends SceneSelection {
  /** Only says what it would write. */
  dryRun?: boolean
}

/** A value the console can take as it is; scene fields it can't (read-only, confirm-only) are left alone. */
function writable(kind: ConsoleKind, entry: MixDiffEntry): MixValue | null {
  if (entry.after === null) return null
  const value = { target: entry.target, param: entry.param, value: entry.after }
  try {
    resolveMixValue(kind, value)
    return value
  } catch (error) {
    if (error instanceof MixingInputError) return null
    throw error
  }
}

/**
 * Puts the console back as snapshot or backup `id` holds it, all of it or
 * the strips and sections chosen: what differs from now is written as one
 * change group, through the safety rules for `writer`'s source, so one undo
 * puts it all back. No confirmation: the restore itself is undoable.
 * AI Mixing: osc_restore_snapshot, osc_push_snapshot, osc_backup_restore.
 */
export async function restoreScene(
  id: number,
  options: RestoreOptions,
  writer: MixWriter,
): Promise<RestoreResult> {
  const scene = getScene(id)
  const now = await readConsoleScene()
  if (now.family !== scene.family) {
    throw new MixingInputError('This scene is from another kind of console')
  }
  const chosen =
    (options.strips?.length ?? 0) + (options.categories?.length ?? 0) > 0
      ? selectScene(scene.lines, options)
      : scene.lines
  const kind = connectedSession().address.kind
  const planned: MixDiffEntry[] = []
  const changes: MixValue[] = []
  for (const entry of diffLines(now.lines, chosen, scene.family)) {
    const value = writable(kind, entry)
    if (!value) continue
    planned.push(entry)
    changes.push(value)
  }
  const none = { groupId: null, applied: 0, skipped: 0, failed: null }
  if (options.dryRun || changes.length === 0) return { planned, ...none }
  const result = await applyTracked({
    changes,
    source: writer.source,
    reason: `${RESTORE_REASON}${scene.name}`,
    userId: writer.userId,
  })
  return {
    planned,
    // Nothing logged (every change left its value as it was): nothing to undo.
    groupId:
      result.applied.length + result.skipped.length > 0 ? result.groupId : null,
    applied: result.applied.length,
    skipped: result.skipped.length,
    failed: result.failed && {
      address: planned[changes.indexOf(result.failed.change)]?.address ?? '',
      error: result.failed.error,
    },
  }
}
