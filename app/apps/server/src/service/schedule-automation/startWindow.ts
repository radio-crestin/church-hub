import { goalMoment } from '../countdown/goalMoment'
import type { StartOnDays } from '../schedules/types'

/** How late a presentation with no time to count to may still start. */
const LATEST_START_MS = 2 * 60 * 60_000

/**
 * When a presentation may start by itself on the day of `now` (epoch ms, end
 * excluded): from its time until its countdown is over. Null on other days.
 */
export function startWindow(
  startOn: StartOnDays,
  countsTo: string | null,
  now: Date,
): { from: number; until: number } | null {
  if (!startOn.days.includes(now.getDay())) return null
  const [hours = 0, minutes = 0] = startOn.from.split(':').map(Number)
  const from = new Date(now).setHours(hours, minutes, 0, 0)
  const over = countsTo && goalMoment({ until: 'time', time: countsTo }, from)
  return { from, until: over && over > from ? over : from + LATEST_START_MS }
}
