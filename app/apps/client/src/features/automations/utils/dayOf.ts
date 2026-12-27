const startOfDay = (at: number | Date) => new Date(at).setHours(0, 0, 0, 0)

/** Which day a moment was: today, yesterday, or its date in the language ("Sunday, December 14"). */
export function dayOf(
  at: number,
  language: string,
): { recent: 'today' | 'yesterday' | null; date: string } {
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const day = startOfDay(at)
  return {
    recent:
      day === startOfDay(Date.now())
        ? 'today'
        : day === startOfDay(yesterday)
          ? 'yesterday'
          : null,
    date: new Intl.DateTimeFormat(language, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(at),
  }
}
