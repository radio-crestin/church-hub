/** A Sunday, to count the days of the week from. */
const SUNDAY = { year: 2024, month: 0, day: 7 }

/** A day of the week (0: Sunday) in the app's language: "Sun", "Sunday". */
export function weekdayName(
  day: number,
  language: string,
  weekday: 'short' | 'long',
): string {
  const name = new Intl.DateTimeFormat(language, { weekday })
    .format(new Date(SUNDAY.year, SUNDAY.month, SUNDAY.day + day))
    .replace(/\.$/, '')
  return name.charAt(0).toUpperCase() + name.slice(1)
}
