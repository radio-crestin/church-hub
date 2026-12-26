import type { ScheduleItem } from '~/features/schedules/types'
import type { SlideDeck } from '../../types'

/** This database's own id of an item, not a slide's id. */
export const isItemId = (name: string) => /^\d+$/.test(name)

/** The ids of an item's slides; none when it isn't a Slides item. */
export const slideIdsOf = (item: ScheduleItem): string[] =>
  item.itemType === 'slides'
    ? (item.itemConfig as SlideDeck).slides.map(({ id }) => id)
    : []

/**
 * The program's Slides item an address names: by this database's id, or by
 * the id of one of its slides, which is the same on every device (an item
 * has no such id of its own).
 */
export const findDeckItem = (
  items: ScheduleItem[] | undefined,
  name: string,
): ScheduleItem | undefined =>
  items?.find((item) =>
    isItemId(name)
      ? item.itemType === 'slides' && item.id === Number(name)
      : slideIdsOf(item).includes(name),
  )
