/** A loudness or a level as read: one decimal, "−∞" at the floor. */
export function dbText(value: number | null | undefined): string {
  if (value === null || value === undefined || value <= -90) return '−∞'
  return value.toFixed(1).replace('-', '−')
}
