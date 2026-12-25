import type { CountdownConfig } from '~/features/countdown/types'
import type { ScheduleItem } from '../types'

/** A countdown shown over the steps after it instead of as a slide of its own. */
export function isOverlayCountdown(
  item: Pick<ScheduleItem, 'itemType' | 'itemConfig'>,
): boolean {
  return (
    item.itemType === 'countdown' &&
    (item.itemConfig as CountdownConfig | null)?.display === 'over'
  )
}
