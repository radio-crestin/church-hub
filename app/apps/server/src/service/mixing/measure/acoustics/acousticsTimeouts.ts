/**
 * How long each acoustics action may take in the audio process (ms): a big
 * non-rectangular room's modes or ray tracing take a while, an analysis of
 * many captures longer.
 */
export const ACOUSTICS_TIMEOUT_MS = {
  predict: 300_000,
  roomView: 300_000,
  analyze: 600_000,
} as const
