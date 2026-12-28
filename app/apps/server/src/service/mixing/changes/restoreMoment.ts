import { randomUUID } from 'node:crypto'

import { inConsoleTurn } from './consoleTurn'
import { netChanges } from './log/netChanges'
import { mixValueKey } from './mixValueKey'
import type { TrackedResult } from './types'
import { withSetupTags } from './withSetupTags'
import { writeDiff } from './writeDiff'
import { restoreBroadcastMoment } from '../broadcast/changes/restoreBroadcastMoment'
import { connectedSession } from '../console/consoleConnection'
import { restoreHostFxMoment } from '../hostfx/changes/restoreHostFxMoment'
import type { MixDiffEntry, RestoreResult } from '../scenes/types'
import type { MixWriter } from '../tools/types'

const isEffectType = (entry: MixDiffEntry) =>
  entry.target.kind === 'fx' && entry.param === 'type'

/** The reason a return to a moment is logged with: the app shows "Back to <time>". */
export const MOMENT_REASON = 'moment:'

export interface MomentOptions {
  /** Also puts back routing, +48V and the console's settings changed since, which are otherwise held. */
  withSetup?: boolean
}

/**
 * Puts every parameter changed since `at` back where it was then, as one
 * change group (undo it as one); a locator's "Back to here". Setup changed
 * since is held unless `withSetup`, as a scene restore holds it, by the
 * same rule. The virtual mixer's Host FX and broadcast mix changed since go
 * back too, in the same turn and the same group. Changes whose
 * value before wasn't known stay. Null when nothing changed since, or
 * nothing logged and nothing held.
 */
export async function restoreMoment(
  at: number,
  writer: MixWriter,
  options: MomentOptions = {},
): Promise<RestoreResult | null> {
  return inConsoleTurn(async () => {
    const kind = connectedSession().address.kind
    const reason = `${MOMENT_REASON}${at}`
    const net = netChanges({ since: at }).filter((e) => e.before !== null)
    const back = net
      .filter(
        (entry) =>
          // A mixer added or removed since stays so: a moment is of the sound.
          !['hostfx', 'broadcast', 'mixer'].includes(entry.target.kind),
      )
      // What is written is the value it had then.
      .map((entry) => ({ ...entry, before: entry.after, after: entry.before }))
      // An effect's type first: loading it resets the slot's settings, which
      // then go back in the units of the effect they were set on.
      .sort((a, b) => Number(isEffectType(b)) - Number(isEffectType(a)))
    const result: RestoreResult = back.length
      ? await writeDiff({
          kind,
          entries: withSetupTags(back, kind),
          withSetup: options.withSetup,
          reason,
          writer,
        })
      : NOTHING_WRITTEN
    const groupId = result.groupId ?? randomUUID()
    const virtual = [
      await restoreHostFxMoment(net, { ...writer, reason }, groupId),
      await restoreBroadcastMoment(net, { ...writer, reason }, groupId),
    ].filter((r): r is TrackedResult => r !== null)
    const virtualApplied = virtual.reduce((n, r) => n + r.applied.length, 0)
    const written =
      result.groupId !== null ||
      result.failed !== null ||
      virtualApplied > 0 ||
      virtual.some((r) => r.failed)
    if (!written && result.held.length === 0) return null
    if (virtual.length === 0) return result
    const failed =
      result.failed ??
      virtual.map(virtualFailure).find((f) => f !== null) ??
      null
    return {
      ...result,
      groupId: virtualApplied ? groupId : result.groupId,
      applied: result.applied + virtualApplied,
      failed,
      partial: result.partial || failed !== null,
    }
  })
}

const NOTHING_WRITTEN: RestoreResult = {
  planned: [],
  groupId: null,
  applied: 0,
  skipped: 0,
  failed: null,
  partial: false,
  unread: [],
  held: [],
}

function virtualFailure(result: TrackedResult): RestoreResult['failed'] {
  if (!result.failed) return null
  const { target, param } = result.failed.change
  return { address: mixValueKey(target, param), error: result.failed.error }
}
