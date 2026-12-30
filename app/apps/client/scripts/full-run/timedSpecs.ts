/**
 * Specs that hold the app to milliseconds: beside others they'd time the
 * machine, so they run after them. The first round's two parts mostly wait,
 * and share it; the heavy jobs keep it busy, and have it alone.
 */
export const TIMED_SPECS: readonly (readonly RegExp[])[] = [
  [
    /^resource-budgets\.spec\.ts$/,
    /^(relay-signalling-budget|mixing-meter-latency)\.spec\.ts$/,
  ],
  [/^remote-access-gone-devices\.spec\.ts$/],
  [/^slides-under-heavy-work\.api\.spec\.ts$/],
]
