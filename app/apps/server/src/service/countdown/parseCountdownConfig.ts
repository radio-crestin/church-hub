import {
  COUNTDOWN_ENDINGS,
  COUNTDOWN_PLACES,
  COUNTDOWN_SIZE,
  type CountdownConfig,
  type CountdownGoal,
  MAX_COUNTDOWN_MINUTES,
} from './types'

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const MAX_TEXT = 500

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_TEXT

function isOneOf<T extends string>(
  values: readonly T[],
  value: unknown,
): value is T {
  return values.includes(value as T)
}

function isWithin(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max
}

function toGoal(c: Record<string, unknown>): CountdownGoal | null {
  if (c.until === 'time' && typeof c.time === 'string' && TIME.test(c.time)) {
    return { until: 'time', time: c.time }
  }
  if (
    c.until === 'minutes' &&
    Number.isInteger(c.minutes) &&
    isWithin(c.minutes, 1, MAX_COUNTDOWN_MINUTES)
  ) {
    return { until: 'minutes', minutes: c.minutes }
  }
  return null
}

/** Checks a countdown's settings as the API receives them; null when they don't fit. */
export function parseCountdownConfig(value: unknown): CountdownConfig | null {
  if (typeof value !== 'object' || value === null) return null
  const c = value as Record<string, unknown>
  const goal = toGoal(c)
  const { title, display, size, place, atZero, message, fadeMusic } = c
  if (
    !goal ||
    !isText(title) ||
    !isText(message) ||
    !isOneOf(['slide', 'over'], display) ||
    !isWithin(size, COUNTDOWN_SIZE.min, COUNTDOWN_SIZE.max) ||
    !isOneOf(COUNTDOWN_PLACES, place) ||
    !isOneOf(COUNTDOWN_ENDINGS, atZero) ||
    typeof fadeMusic !== 'boolean'
  ) {
    return null
  }
  return {
    ...goal,
    title,
    display,
    size,
    place,
    atZero,
    message,
    fadeMusic,
  }
}
