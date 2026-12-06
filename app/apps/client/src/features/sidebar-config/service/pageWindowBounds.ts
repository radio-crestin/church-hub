import { boundsOnAnyMonitor } from '../utils/boundsOnAnyMonitor'
import { centredWindowBounds } from '../utils/centredWindowBounds'
import { toLogicalBounds, type WindowBounds } from '../utils/windowBounds'

/**
 * Where a page window opens: where the operator last left it, when that is
 * still on a connected monitor; otherwise 80% of the work area of the monitor
 * the main window is on, centred. Null when the shell names no monitor at
 * all, so the window falls back to the OS's own centring.
 */
export async function pageWindowBounds(
  remembered: WindowBounds | null,
): Promise<WindowBounds | null> {
  const { availableMonitors, currentMonitor, primaryMonitor } = await import(
    '@tauri-apps/api/window'
  )
  if (remembered) {
    const monitors = (await availableMonitors()).map((monitor) =>
      toLogicalBounds(monitor.position, monitor.size, monitor.scaleFactor),
    )
    if (boundsOnAnyMonitor(remembered, monitors)) return remembered
  }

  // Asked from the main window, so this is the monitor the operator works on.
  const monitor = (await currentMonitor()) ?? (await primaryMonitor())
  if (!monitor) return null
  const { position, size } = monitor.workArea
  return centredWindowBounds(
    toLogicalBounds(position, size, monitor.scaleFactor),
  )
}
