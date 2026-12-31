import type { ScheduleItem, ScheduleWithItems } from './types'
import { holdsPermission } from '../../middleware/permissions'
import type { RequestContext } from '../../middleware/types'

const withoutNote = (item: ScheduleItem): ScheduleItem => ({
  ...item,
  note: null,
  childSchedule: item.childSchedule && {
    ...item.childSchedule,
    items: item.childSchedule.items.map(withoutNote),
  },
})

/**
 * A presentation as the request's user may read it: its notes, and what its
 * blank screens say, are only for those who edit or run presentations.
 */
export function notesFor(
  context: RequestContext | null,
  schedule: ScheduleWithItems,
): ScheduleWithItems {
  const reads =
    holdsPermission(context, 'programs.edit') ||
    holdsPermission(context, 'control_room.control')
  return reads
    ? schedule
    : { ...schedule, items: schedule.items.map(withoutNote) }
}
