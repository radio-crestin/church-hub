import { and, eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingHostFxSlots } from '../../../../db/schema/mixing'
import { emitMixingEvent } from '../../mixingEvents'

/** Forgets a slot of a console, and tells the Mixing pages. */
export function deleteSlot(consoleId: string, slotId: string): void {
  getDatabase()
    .delete(mixingHostFxSlots)
    .where(
      and(
        eq(mixingHostFxSlots.consoleId, consoleId),
        eq(mixingHostFxSlots.slotId, slotId),
      ),
    )
    .run()
  emitMixingEvent({ type: 'hostfx' })
}
