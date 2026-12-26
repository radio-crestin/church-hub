import type { RoundLimits } from './types'

/**
 * A round this small (someone's edits, here or on another device) takes a few
 * milliseconds, and starting a helper takes longer. The browser build swaps
 * this file (worker/shims/roundLimits.ts): there every round runs in place.
 */
export const ROUND_LIMITS: RoundLimits | null = {
  rows: 40,
  segments: 5,
  bytes: 64 * 1024,
}
