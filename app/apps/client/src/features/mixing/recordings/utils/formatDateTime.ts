/** A recording's date and time in the app's language: "18 Dec, 10:34", with the year when it isn't this one. */
export function formatDateTime(iso: string, language: string): string {
  const date = new Date(iso)
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== new Date().getFullYear() && {
      year: 'numeric',
    }),
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}
