import {
  parseScene,
  type SceneSelection,
  selectScene,
} from '@church-hub/mixer-osc'

import { diffLines } from './diffLines'
import { getScene } from './getScene'
import { readConsoleScene } from './readConsoleScene'
import type { RestoreResult } from './types'
import { inConsoleTurn } from '../changes/consoleTurn'
import { writeDiff } from '../changes/writeDiff'
import { connectedSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import type { MixWriter } from '../tools/types'

/** The reason a restore's changes are logged with: the app shows "Restored <name>". */
export const RESTORE_REASON = 'restore:'

export interface RestoreOptions extends SceneSelection {
  /** Only says what it would write. */
  dryRun?: boolean
  /** Writes the setup too (routing, +48V, the console's settings), which a restore otherwise leaves as it is. */
  withSetup?: boolean
  /** What the change group is logged as; `restore:<name>` when omitted. */
  reason?: string
}

/**
 * Puts the console back as snapshot or backup `id` holds it, all of it or
 * the strips and sections chosen: what differs from now is written as one
 * change group, through the safety rules for `writer`'s source, so one undo
 * puts it all back. No confirmation: the restore itself is undoable.
 * Only the sound is written: routing, phantom power and the console's
 * settings (oscillator, talkback) stay as they are unless `withSetup`, and
 * its state (solo, `/-prefs`) never changes. When the console stops
 * answering midway, what was written stays in the group with `failed` set;
 * nodes it never answered for are left as they are and listed in `unread`.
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
    const chosenNodes = new Set(parseScene(chosen).keys())
    return writeDiff({
      kind: connectedSession().address.kind,
      entries: diffLines(now.lines, chosen, scene.family),
      withSetup: options.withSetup,
      dryRun: options.dryRun,
      reason: options.reason ?? `${RESTORE_REASON}${scene.name}`,
      writer,
      // Nodes the console never answered for, even asked again: unknown, so left as they are.
      unread: now.missing.filter((node) => chosenNodes.has(node)),
    })
  })
}
