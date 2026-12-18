/** The time under a pointer on a timeline element, in ms, kept inside the recording. */
export function timeAtX(
  clientX: number,
  element: HTMLElement,
  durationMs: number,
): number {
  const rect = element.getBoundingClientRect()
  const part = (clientX - rect.left) / Math.max(1, rect.width)
  return Math.round(Math.min(1, Math.max(0, part)) * durationMs)
}
