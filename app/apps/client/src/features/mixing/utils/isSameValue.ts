import type { ValueScale } from './valueScale'

/**
 * Under a hundredth of the control's travel. A console reads a value back on
 * its own steps (an X32 has 201 EQ frequencies and 72 Qs, so 1000 Hz comes
 * back 990.9 and a Q of 1.5 as 1.53), so a value read back this close is the
 * one sent. A snapped drag step is wider, so an older step never passes.
 */
const SAME_TRAVEL = 0.01

export function isSameValue(scale: ValueScale, a: number, b: number): boolean {
  return Math.abs(scale.toPosition(a) - scale.toPosition(b)) < SAME_TRAVEL
}
