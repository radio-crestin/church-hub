const two = (value: number) => String(value).padStart(2, '0')

/** Whether a countdown shows its hours: 1:05:00. */
export const hasHours = (seconds: number): boolean => seconds >= 3600

/** Seconds as a countdown shows them: 09:42, or 1:05:00 from an hour up. */
export function formatTimeLeft(seconds: number): string {
  const rest = `${two(Math.floor((seconds % 3600) / 60))}:${two(seconds % 60)}`
  return hasHours(seconds) ? `${Math.floor(seconds / 3600)}:${rest}` : rest
}
