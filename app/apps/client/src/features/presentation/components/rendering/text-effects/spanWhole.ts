export interface UnitTime {
  /** When the unit starts to move, and for how long it does */
  startMs: number
  unitMs: number
  /** The whole effect */
  totalMs: number
}

/**
 * One unit's keyframes laid over the whole effect: it holds its first frame
 * until it starts and its last one until everything is done. All units then
 * start and end together, so the page is woken once at the end instead of
 * once per letter, and the compositor does the rest alone.
 */
export function spanWhole(
  frames: Keyframe[],
  easing: string,
  { startMs, unitMs, totalMs }: UnitTime,
): Keyframe[] {
  const at = (part: number) => Math.min(1, (startMs + part * unitMs) / totalMs)
  const moved = frames.map((frame, index) => ({
    easing,
    ...frame,
    offset: at(frame.offset ?? index / (frames.length - 1)),
  }))
  return [
    { ...moved[0], offset: 0 },
    ...moved,
    { ...moved[moved.length - 1], offset: 1 },
  ]
}
