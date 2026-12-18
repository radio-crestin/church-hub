import type { Point2 } from '../types'

const STEPS: Record<string, Point2> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

/** How far an arrow key moves an item on the plan: 10 cm, 1 cm with Shift; null for other keys. */
export function nudgeOf(key: string, fine: boolean): Point2 | null {
  const step = STEPS[key]
  if (!step) return null
  const metres = fine ? 0.01 : 0.1
  return { x: step.x * metres, y: step.y * metres }
}
