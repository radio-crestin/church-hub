/** A day and a time in the app's language: "17 Dec, 10:34". */
export function formatMoment(at: number, language: string): string {
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(at)
}
