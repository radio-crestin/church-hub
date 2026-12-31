import type { ScheduleItem } from '../../types'

/**
 * Whether the church's computer keeps notes and blank screens: a phone can be
 * on a newer version than it, and an older one leaves `note` out of its items.
 */
export const keepsNotes = (items: ScheduleItem[]): boolean =>
  items.every((item) => item.note !== undefined)
