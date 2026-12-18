import { nullAngleDeg } from './nullAngleDeg'
import type { PolarPattern } from './types'

/** The angles of most rejection on both sides (e.g. [126, 234]): the datasheet's, else the pattern's; empty for omni. */
export function polarNulls(
  pattern: PolarPattern,
  nullsDeg?: number[],
): number[] {
  const nullAt = nullAngleDeg(pattern)
  const nulls = nullsDeg ?? (nullAt === null ? [] : [nullAt])
  return [...new Set(nulls.flatMap((d) => [d, 360 - d]))].sort((a, b) => a - b)
}
