/** A time of day in the app's language: "10:34". */
export function formatClock(at: number, language: string): string {
  return new Intl.DateTimeFormat(language, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(at)
}
