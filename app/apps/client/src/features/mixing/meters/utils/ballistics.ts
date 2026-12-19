/** How fast a bar falls back once the sound stops, in dB a second. */
const FALL_DB_PER_S = 24
/** How long a peak tick holds before it falls. */
const PEAK_HOLD_MS = 1500
const PEAK_FALL_DB_PER_S = 12
/** How long a bar and its peak take to fall from full scale to silence (-90 dB) once the sound stops. */
export const BALLISTICS_SETTLE_MS =
  Math.max(90 / FALL_DB_PER_S, PEAK_HOLD_MS / 1000 + 90 / PEAK_FALL_DB_PER_S) *
  1000

/** One bar's shown level and its peak tick, as a meter's eye follows the sound. */
export interface Ballistics {
  level: number
  peak: number
  peakAt: number
  at: number
}

export const restingBallistics = (): Ballistics => ({
  level: -90,
  peak: -90,
  peakAt: 0,
  at: 0,
})

/** Moves a bar towards `target`: up at once, down at FALL_DB_PER_S; the peak holds, then falls. */
export function follow(state: Ballistics, target: number, now: number): void {
  const seconds = state.at ? Math.min(0.25, (now - state.at) / 1000) : 0
  state.at = now
  state.level = Math.max(target, state.level - FALL_DB_PER_S * seconds)
  if (state.level >= state.peak) {
    state.peak = state.level
    state.peakAt = now
  } else if (now - state.peakAt > PEAK_HOLD_MS) {
    state.peak = Math.max(
      state.level,
      state.peak - PEAK_FALL_DB_PER_S * seconds,
    )
  }
}
