import type { StartOnDays } from './types'
import { isTimeOfDay } from '../../utils/isTimeOfDay'

const isWeekday = (day: unknown) =>
  Number.isInteger(day) && (day as number) >= 0 && (day as number) <= 6

/** The days a presentation starts on as given to the API, checked. */
export function toStartOnDays(value: StartOnDays | null): StartOnDays | null {
  if (value === null) return null
  const { days, from } = value
  if (!Array.isArray(days) || days.length === 0 || !days.every(isWeekday)) {
    throw new Error('Choose at least one day of the week (0-6) to start on')
  }
  if (!isTimeOfDay(from)) throw new Error(`Not a time of day: ${from}`)
  return { days: [...new Set(days)].sort(), from }
}
