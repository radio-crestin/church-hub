import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingRoutingRestores } from '../../../db/schema/mixing-recordings'

/** Forgets a console's restore point. */
export function deleteRoutingRestore(consoleId: string): void {
  getDatabase()
    .delete(mixingRoutingRestores)
    .where(eq(mixingRoutingRestores.consoleId, consoleId))
    .run()
}
