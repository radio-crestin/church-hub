import { type SceneSelection, selectScene } from '@church-hub/mixer-osc'

import { diffLines } from './diffLines'
import { getScene } from './getScene'
import { readConsoleScene } from './readConsoleScene'
import type { MixDiffEntry, RestoreResult, SceneSetup } from './types'
import { applyTracked } from '../changes/applyTracked'
import { inConsoleTurn } from '../changes/consoleTurn'
import { mixValueKey } from '../changes/mixValueKey'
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
  /** Writes the setup too (routing, +48V, the console's settings), which a restore otherwise leaves as it is. */
  withSetup?: boolean
}

/** How many setup parameters of each kind were left as they are. */
function countHeld(held: SceneSetup[]): RestoreResult['held'] {
  const counts = new Map<SceneSetup, number>()
  for (const setup of held) counts.set(setup, (counts.get(setup) ?? 0) + 1)
  return [...counts].map(([setup, count]) => ({ setup, count }))
}

/**
 * A value the console can take as it is, with the key it is logged by (its
 * parameter's one name); scene fields it can't take (read-only, confirm-only)
 * are left alone.
 */
function writable(
  kind: ConsoleKind,
  entry: MixDiffEntry,
): { value: MixValue; key: string } | null {
  if (entry.after === null) return null
  const value = { target: entry.target, param: entry.param, value: entry.after }
  try {
    const { change } = resolveMixValue(kind, value)
    return { value, key: mixValueKey(change.target, change.param) }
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
 * Only the sound is written: routing, phantom power and the console's
 * settings (oscillator, talkback) stay as they are unless `withSetup`, and
 * its state (solo, `/-prefs`) never changes. When the console stops
 * answering midway, what was written stays in the group with `failed` set.
 * AI Mixing: osc_restore_snapshot, osc_push_snapshot, osc_backup_restore.
 */
export async function restoreScene(
  id: number,
  options: RestoreOptions,
  writer: MixWriter,
): Promise<RestoreResult> {
  return inConsoleTurn(async () => {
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
    const keys: string[] = []
    const held: SceneSetup[] = []
    for (const entry of diffLines(now.lines, chosen, scene.family)) {
      const write = writable(kind, entry)
      if (!write) continue
      if (entry.setup && !options.withSetup) {
        held.push(entry.setup)
        continue
      }
      planned.push(entry)
      changes.push(write.value)
      keys.push(write.key)
    }
    const none = {
      groupId: null,
      applied: 0,
      skipped: 0,
      failed: null,
      partial: false,
      held: countHeld(held),
    }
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
        result.applied.length + result.skipped.length > 0
          ? result.groupId
          : null,
      applied: result.applied.length,
      skipped: result.skipped.length,
      failed: result.failed && {
        // The failed change comes back by its one name, so it is found by key.
        address:
          planned[
            keys.indexOf(
              mixValueKey(
                result.failed.change.target,
                result.failed.change.param,
              ),
            )
          ]?.address ?? '',
        error: result.failed.error,
      },
      partial: result.failed !== null,
      held: none.held,
    }
  })
}
