import { and, eq, inArray, isNotNull } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingPlaybookRuns } from '../../../../db/schema/mixing-playbooks'
import { emitMixingEvent } from '../../mixingEvents'

/**
 * Stops the playbooks Church Hub sessions were running (running or waiting
 * for the person): one session's when it is closed, or every session's when
 * the server starts, as no session outlives it. Nobody is left to go on
 * with them, so they must not show as going or waiting.
 */
export function stopSessionRuns(sessionId?: string): void {
  const stopped = getDatabase()
    .update(mixingPlaybookRuns)
    .set({ status: 'stopped', updatedAt: new Date() })
    .where(
      and(
        sessionId === undefined
          ? isNotNull(mixingPlaybookRuns.sessionId)
          : eq(mixingPlaybookRuns.sessionId, sessionId),
        inArray(mixingPlaybookRuns.status, ['running', 'waiting-for-user']),
      ),
    )
    .returning({ key: mixingPlaybookRuns.key })
    .all()
  if (stopped.length > 0) emitMixingEvent({ type: 'playbooks' })
}
