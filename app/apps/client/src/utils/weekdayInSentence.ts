/** A Sunday, to count the days of the week from. */
const SUNDAY = { year: 2024, month: 0, day: 7 }

/** A day of the week (0: Sunday) as the language writes it within a sentence: "Sunday", "duminică". */
export function weekdayInSentence(
  day: number,
  language: string,
  weekday: 'short' | 'long' = 'long',
): string {
  return new Intl.DateTimeFormat(language, { weekday })
    .format(new Date(SUNDAY.year, SUNDAY.month, SUNDAY.day + day))
    .replace(/\.$/, '')
}
