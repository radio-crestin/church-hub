import i18n from '~/i18n/config'
import { scheduleItemShortTitle } from './scheduleItemShortTitle'
import type { ScheduleItem } from '../types'

/** What the add menu calls each kind of entry (common.json's `addMenu`). */
function kindKey(item: ScheduleItem): string {
  switch (item.itemType) {
    case 'bible_passage':
      return 'biblePassage'
    case 'web_page':
      return 'webPage'
    case 'schedule':
      return 'program'
    case 'slide':
      return item.slideType === 'versete_tineri'
        ? 'verseteTineri'
        : (item.slideType ?? 'announcement')
    default:
      return item.itemType
  }
}

/** An entry's short name, or its kind for one that has none (a video). */
export const scheduleItemName = (item: ScheduleItem): string =>
  scheduleItemShortTitle(item) ||
  i18n.t(`addMenu.${kindKey(item)}`, { ns: 'common' })
