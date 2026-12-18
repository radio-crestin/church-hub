import { and, eq } from 'drizzle-orm'

import type { RestoreOwner } from './types'
import { getDatabase } from '../../../db'
import { mixingRoutingRestores } from '../../../db/schema/mixing-recordings'

/** Forgets an owner's restore point on a console. */
export function deleteRoutingRestore(
  consoleId: string,
  owner: RestoreOwner,
): void {
  getDatabase()
    .delete(mixingRoutingRestores)
    .where(
      and(
        eq(mixingRoutingRestores.consoleId, consoleId),
        eq(mixingRoutingRestores.owner, owner.kind),
        eq(mixingRoutingRestores.ownerId, owner.id),
      ),
    )
    .run()
}
