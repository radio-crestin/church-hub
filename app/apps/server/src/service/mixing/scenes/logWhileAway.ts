import { randomUUID } from 'node:crypto'

import type { MixDiffEntry } from './types'
import { getDatabase } from '../../../db'
import { upsertChange } from '../changes/log/upsertChange'
import { emitMixingEvent } from '../mixingEvents'

/** The reason of changes found on the console that nobody saw made: the app shows "Changed while not watched". */
export const WHILE_AWAY_REASON = 'while_away'
/** At most this many are logged at once (a console reset would be thousands). */
const MAX_LOGGED = 500

/**
 * Logs what changed on the console while Church Hub wasn't watching (it was
 * off, or nobody had the Changes view open) as the console's own changes, one
 * group; returns how many.
 */
export function logWhileAway(entries: MixDiffEntry[]): number {
  const logged = entries.filter((e) => e.after !== null).slice(0, MAX_LOGGED)
  if (logged.length === 0) return 0
  const groupId = randomUUID()
  // One transaction: a commit per row blocks the server on a busy disk.
  getDatabase().transaction(
    () => {
      for (const entry of logged) {
        upsertChange({
          groupId,
          source: 'console',
          reason: WHILE_AWAY_REASON,
          change: {
            target: entry.target,
            param: entry.param,
            value: entry.after!,
          },
          setting: entry.setting,
          before: entry.before,
          after: entry.after,
          status: 'applied',
          skipReason: null,
          undoOf: null,
          user: null,
          agent: null,
        })
      }
    },
    { behavior: 'immediate' },
  )
  emitMixingEvent({ type: 'changes' })
  return logged.length
}
