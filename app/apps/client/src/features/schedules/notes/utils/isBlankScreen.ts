import type { ScheduleItem } from '../../types'

/** An entry that shows nothing on the screens; its text is its note. */
export const isBlankScreen = (item: ScheduleItem): boolean =>
  item.itemType === 'slide' && item.slideType === 'blank'
