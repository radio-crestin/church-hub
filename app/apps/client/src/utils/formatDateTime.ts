/** A date and time in the app's language ('—' when there is none). */
export function formatDateTime(ms: number | null, language: string): string {
  if (!ms) return '—'
  return new Date(ms).toLocaleString(language)
}
