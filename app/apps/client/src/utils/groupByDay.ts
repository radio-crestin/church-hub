const DAY_MS = 24 * 60 * 60 * 1000

const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0)

/**
 * What happened (newest first) by the day it did, each day named: "Today",
 * "Yesterday", then its date, with the year when it isn't this one.
 */
export function groupByDay<T>(
  items: T[],
  timeOf: (item: T) => number,
  language: string,
  names: { today: string; yesterday: string },
): { day: number; label: string; items: T[] }[] {
  const today = startOfDay(Date.now())
  const thisYear = new Date(today).getFullYear()
  const dayName = (day: number) => {
    if (day === today) return names.today
    if (day === startOfDay(today - DAY_MS / 2)) return names.yesterday
    const date = new Date(day)
    return date.toLocaleDateString(language, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      ...(date.getFullYear() !== thisYear && { year: 'numeric' }),
    })
  }
  const days: { day: number; label: string; items: T[] }[] = []
  for (const item of items) {
    const day = startOfDay(timeOf(item))
    if (day !== days.at(-1)?.day) {
      days.push({ day, label: dayName(day), items: [] })
    }
    days.at(-1)?.items.push(item)
  }
  return days
}
