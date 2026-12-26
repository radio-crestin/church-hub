import type { CountdownGoal } from './types'

/**
 * When a countdown starting `now` reaches zero (epoch ms). A time of day is
 * the nearest one, before or after `now`: at 10:05 a countdown to 10:00 is
 * over, and at 23:30 one to 00:00 has half an hour to go.
 */
export function goalMoment(goal: CountdownGoal, now = Date.now()): number {
  if (goal.until === 'minutes') return now + goal.minutes * 60_000
  const [hours = 0, minutes = 0] = goal.time.split(':').map(Number)
  const moments = [-1, 0, 1].map((days) => {
    const day = new Date(now)
    day.setDate(day.getDate() + days)
    return day.setHours(hours, minutes, 0, 0)
  })
  return moments.reduce((nearest, moment) =>
    Math.abs(moment - now) <= Math.abs(nearest - now) ? moment : nearest,
  )
}
