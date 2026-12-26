import type { ScheduleStep } from './buildScheduleSteps'
import { isOverlayCountdown } from '../schedule-items/isOverlayCountdown'
import type { ScheduleItem } from '../schedules/types'

export interface CoveringCountdown {
  item: ScheduleItem
  /** The first step it is shown over. */
  firstStepIndex: number
}

/**
 * The countdown shown over a step: the last countdown item before it, when
 * that one is over the slides; null when it is a slide of its own (which ends
 * the one before it), is skipped, or there is none.
 */
export function coveringCountdown(
  items: ScheduleItem[],
  steps: ScheduleStep[],
  stepIndex: number,
): CoveringCountdown | null {
  const step = steps[stepIndex]
  if (!step) return null
  const place = (id: number) => items.findIndex((item) => item.id === id)
  const item = items
    .slice(0, place(step.item.id))
    .reverse()
    .find((it) => it.itemType === 'countdown' && !it.skipped)
  if (!item || !isOverlayCountdown(item)) return null
  const at = place(item.id)
  return {
    item,
    firstStepIndex: steps.findIndex((s) => place(s.item.id) > at),
  }
}
