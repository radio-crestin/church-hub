import { inConsoleTurn } from './consoleTurn'
import { netChanges } from './log/netChanges'
import { withSetupTags } from './withSetupTags'
import { writeDiff } from './writeDiff'
import { connectedSession } from '../console/consoleConnection'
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
 * same rule. Changes whose value before wasn't known stay. Null when
 * nothing changed since, or nothing logged and nothing held.
 */
export async function restoreMoment(
  at: number,
  writer: MixWriter,
  options: MomentOptions = {},
): Promise<RestoreResult | null> {
  return inConsoleTurn(async () => {
    const kind = connectedSession().address.kind
    // The console's parameters: Host FX (the virtual mixer) is undone from Changes.
    const back = netChanges({ since: at })
      .filter(
        (entry) => entry.before !== null && entry.target.kind !== 'hostfx',
      )
      // What is written is the value it had then.
      .map((entry) => ({ ...entry, before: entry.after, after: entry.before }))
    if (back.length === 0) return null
    const result = await writeDiff({
      kind,
      entries: withSetupTags(back, kind),
      withSetup: options.withSetup,
      reason: `${MOMENT_REASON}${at}`,
      writer,
    })
    const written = result.groupId !== null || result.failed !== null
    return written || result.held.length > 0 ? result : null
  })
}
