const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/** Whether it is a time of day as the app keeps it: 09:30. */
export function isTimeOfDay(value: unknown): value is string {
  return typeof value === 'string' && TIME.test(value)
}
