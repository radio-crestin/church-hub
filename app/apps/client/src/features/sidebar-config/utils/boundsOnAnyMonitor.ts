import type { WindowBounds } from './windowBounds'

/** How much of a window must lie on a monitor for it to be reachable. */
const MIN_OVERLAP = { width: 100, height: 50 }

/**
 * Whether enough of a window lies on one of the monitors for it to be seen
 * and dragged. False once the screen it was last on has been unplugged. The
 * same rule the desktop shell applies to the main window at start-up.
 */
export function boundsOnAnyMonitor(
  bounds: WindowBounds,
  monitors: WindowBounds[],
): boolean {
  return monitors.some((monitor) => {
    const overlapWidth =
      Math.min(bounds.x + bounds.width, monitor.x + monitor.width) -
      Math.max(bounds.x, monitor.x)
    const overlapHeight =
      Math.min(bounds.y + bounds.height, monitor.y + monitor.height) -
      Math.max(bounds.y, monitor.y)
    return (
      overlapWidth >= MIN_OVERLAP.width && overlapHeight >= MIN_OVERLAP.height
    )
  })
}
