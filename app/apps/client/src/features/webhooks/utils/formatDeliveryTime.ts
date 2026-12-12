/** "14:03:21" today; with the date before it on another day. */
export function formatDeliveryTime(iso: string, language: string): string {
  const at = new Date(iso)
  const isToday = at.toDateString() === new Date().toDateString()
  return isToday
    ? at.toLocaleTimeString(language)
    : at.toLocaleString(language, { dateStyle: 'short', timeStyle: 'medium' })
}
