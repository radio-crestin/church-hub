import {
  MAX_WRITES_PER_PARAMETER,
  MIN_AI_SET_INTERVAL_MS,
  RATE_WINDOW_MS,
} from './safetyLimits'

/** When automation and the assistant last wrote each parameter, within the window. */
const writes = new Map<string, number[]>()
let lastAiSetAt = 0

function recent(key: string, now: number): number[] {
  const times = (writes.get(key) ?? []).filter((t) => now - t < RATE_WINDOW_MS)
  writes.set(key, times)
  return times
}

/** Whether one more automation write to this parameter would pass MAX_WRITES_PER_PARAMETER. */
export function tooManyWrites(key: string, now = Date.now()): boolean {
  return recent(key, now).length >= MAX_WRITES_PER_PARAMETER
}

/** How long until the assistant may apply its next change set (ms). */
export function aiSetWaitMs(now = Date.now()): number {
  return Math.max(0, lastAiSetAt + MIN_AI_SET_INTERVAL_MS - now)
}

/** Whether the assistant applied a change set less than MIN_AI_SET_INTERVAL_MS ago. */
export function aiSetTooSoon(now = Date.now()): boolean {
  return aiSetWaitMs(now) > 0
}

/** Counts automation's or the assistant's applied writes against the limits. */
export function countAutomationWrites(
  keys: string[],
  ai: boolean,
  now = Date.now(),
): void {
  for (const key of keys) writes.set(key, [...recent(key, now), now])
  if (ai && keys.length > 0) lastAiSetAt = now
}
