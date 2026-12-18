/** Local date as YYYY-MM-DD (a line written at 23:30 belongs to that day, not the next one in UTC). */
export function localDate(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}
