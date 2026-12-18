import { and, desc, eq, gte } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'

/** When the agent named `name` last changed the mix, if it did since `since` (ms). */
export function lastAgentChangeAt(name: string, since: number): number | null {
  const row = getDatabase()
    .select({ at: mixingChanges.createdAt })
    .from(mixingChanges)
    .where(
      and(
        eq(mixingChanges.agentName, name),
        gte(mixingChanges.createdAt, new Date(since)),
      ),
    )
    .orderBy(desc(mixingChanges.id))
    .limit(1)
    .get()
  return row ? row.at.getTime() : null
}
