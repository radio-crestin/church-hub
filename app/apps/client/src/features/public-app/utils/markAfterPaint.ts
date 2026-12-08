import { markStep } from './markStep'

/**
 * Marks `step` (markStep) once what is rendered now is on screen: the
 * frame's callback runs before its paint, the task it queues after.
 */
export function markAfterPaint(step: string): void {
  requestAnimationFrame(() => setTimeout(() => markStep(step)))
}
