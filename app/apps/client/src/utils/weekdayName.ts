import { weekdayInSentence } from './weekdayInSentence'

/** A day of the week (0: Sunday) in the app's language, on its own: "Sun", "Sunday". */
export function weekdayName(
  day: number,
  language: string,
  weekday: 'short' | 'long',
): string {
  const name = weekdayInSentence(day, language, weekday)
  return name.charAt(0).toUpperCase() + name.slice(1)
}
