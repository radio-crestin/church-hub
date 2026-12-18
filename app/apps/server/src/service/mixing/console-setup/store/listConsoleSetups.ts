import { and, desc, eq, inArray } from 'drizzle-orm'

import { toConsoleSetup } from './toConsoleSetup'
import { getDatabase } from '../../../../db'
import { mixingConsoleSetups as setups } from '../../../../db/schema/mixing-console-setups'
import type { ConsoleSetup, SetupStatus } from '../types'

/** A room's console setups, newest first: only those in `statuses` when given, `limit` at most. */
export function listConsoleSetups(
  roomId: string,
  filter: { statuses?: SetupStatus[]; limit?: number } = {},
): ConsoleSetup[] {
  const query = getDatabase()
    .select()
    .from(setups)
    .where(
      and(
        eq(setups.roomId, roomId),
        filter.statuses && inArray(setups.status, filter.statuses),
      ),
    )
    .orderBy(desc(setups.createdAt))
  return (filter.limit === undefined ? query : query.limit(filter.limit))
    .all()
    .map(toConsoleSetup)
}
