import { segmentsCross } from './polygon'
import type { Point2 } from '../types'

/** A problem for every two floor edges that cross each other. */
export function crossingEdges(floor: Point2[]): string[] {
  const problems: string[] = []
  const n = floor.length
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (
        segmentsCross(
          floor[i]!,
          floor[(i + 1) % n]!,
          floor[j]!,
          floor[(j + 1) % n]!,
        )
      ) {
        problems.push(
          `floor edges ${i}→${i + 1} and ${j}→${(j + 1) % n} cross: list the corners in order around the room`,
        )
      }
    }
  }
  return problems
}
