/**
 * The limits automation and the assistant write within. The operator (in
 * Church Hub or on the console) and an undo are never limited.
 */

/** One change may move a level at most this far from what the console has (dB). */
export const MAX_LEVEL_STEP_DB = 10

/** The console's -∞ (dB). A send faded fully out, or back in from it, is how X Air mutes a send: not a step. */
export const OFF_DB = -90

/** The window the write limits count over (ms). */
export const RATE_WINDOW_MS = 10_000

/** Automation and the assistant may write one parameter at most this often per window: more is a loop, not a service. */
export const MAX_WRITES_PER_PARAMETER = 4

/** The assistant applies at most one change set per this long (ms). */
export const MIN_AI_SET_INTERVAL_MS = 10_000
