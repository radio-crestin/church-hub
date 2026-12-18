import { getPreacherChannel } from '../../changes/guard/preacherChannel'
import { readSlots } from '../store/readSlots'
import type { PlanContext } from '../types'

/**
 * What the planner needs besides the routing: the console's other slots
 * (so a plan doesn't break them) and the channels something depends on (the
 * preacher's channel is never taken for a USB send or a return unasked).
 */
export function slotContext(consoleId: string, slotId: string): PlanContext {
  const preacher = getPreacherChannel()
  return {
    otherSlots: readSlots(consoleId)
      .filter((s) => s.slotId !== slotId)
      .map(({ slotId: id, name, requires, engine }) => ({
        slotId: id,
        name,
        requires,
        engine,
      })),
    links:
      preacher === null
        ? []
        : [{ channel: preacher, why: "the preacher's channel" }],
  }
}
