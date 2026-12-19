import { randomUUID } from 'node:crypto'

import { inConsoleTurn } from './consoleTurn'
import { netChanges } from './log/netChanges'
import { mixValueKey } from './mixValueKey'
import type { TrackedResult } from './types'
import { withSetupTags } from './withSetupTags'
import { writeDiff } from './writeDiff'
import { connectedSession } from '../console/consoleConnection'
import { restoreHostFxMoment } from '../hostfx/changes/restoreHostFxMoment'
import type { RestoreResult } from '../scenes/types'
import type { MixWriter } from '../tools/types'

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
 * same rule. The virtual mixer's Host FX changed since goes back too, in
 * the same turn and the same group. Changes whose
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
      .filter((entry) => entry.target.kind !== 'hostfx')
      // What is written is the value it had then.
      .map((entry) => ({ ...entry, before: entry.after, after: entry.before }))
    const result: RestoreResult = back.length
      ? await writeDiff({
          kind,
          entries: withSetupTags(back, kind),
          withSetup: options.withSetup,
          reason,
          writer,
        })
      : NOTHING_WRITTEN
    const hostFx = await restoreHostFxMoment(
      net,
      { ...writer, reason },
      result.groupId ?? randomUUID(),
    )
    const written =
      result.groupId !== null ||
      result.failed !== null ||
      (hostFx?.applied.length ?? 0) > 0 ||
      Boolean(hostFx?.failed)
    if (!written && result.held.length === 0) return null
    if (!hostFx) return result
    const failed = result.failed ?? hostFxFailure(hostFx)
    return {
      ...result,
      groupId: hostFx.applied.length ? hostFx.groupId : result.groupId,
      applied: result.applied + hostFx.applied.length,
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

function hostFxFailure(result: TrackedResult): RestoreResult['failed'] {
  if (!result.failed) return null
  const { target, param } = result.failed.change
  return { address: mixValueKey(target, param), error: result.failed.error }
}
