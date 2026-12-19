import { and, eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingMonitorRoutings } from '../../../../db/schema/mixing'
import { emitMixingEvent } from '../../mixingEvents'

/** Forgets a console's monitor routing, and tells the Mixing pages. */
export function deleteMonitorRouting(consoleId: string, mixKey: string): void {
  getDatabase()
    .delete(mixingMonitorRoutings)
    .where(
      and(
        eq(mixingMonitorRoutings.consoleId, consoleId),
        eq(mixingMonitorRoutings.mixKey, mixKey),
      ),
    )
    .run()
  emitMixingEvent({ type: 'monitor' })
}
