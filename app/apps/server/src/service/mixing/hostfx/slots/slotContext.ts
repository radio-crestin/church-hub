import { getPreacherChannel } from '../../changes/guard/preacherChannel'
import { text } from '../../planText/planText'
import { readSlots } from '../store/readSlots'
import type { PlanContext, SlotClaim } from '../types'

/**
 * What the planner needs besides the routing: the console's other slots
 * (so a plan doesn't break them) and the channels something depends on (the
 * preacher's channel is never taken for a USB send or a return unasked).
 * `claims`: what other holders (monitors) hold on this console.
 */
export function slotContext(
  consoleId: string,
  slotId: string,
  claims: SlotClaim[] = [],
): PlanContext {
  const preacher = getPreacherChannel()
  return {
    otherSlots: readSlots(consoleId)
      .filter((s) => s.slotId !== slotId)
      .map(({ slotId: id, name, requires, engine }) => ({
        slotId: id,
        name,
        requires,
        engine,
      }))
      .concat(claims),
    links:
      preacher === null
        ? []
        : [{ channel: preacher, why: text('label.preacherChannel') }],
  }
}
