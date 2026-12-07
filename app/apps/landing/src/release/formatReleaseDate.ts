/** "18 septembrie 2026": a release's day, in the page's language. */
export function formatReleaseDate(isoDate: string, lang: string) {
  return new Intl.DateTimeFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(isoDate))
}
