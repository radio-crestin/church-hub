import {
  chooseProjectionMonitor,
  type Desk,
  type ScreenMonitor,
} from './monitors'

/** A display a window goes on; null leaves it wherever the window opens. */
export type DisplayTarget = ScreenMonitor | null

/** A screen's open window, and the display it was put on. */
export interface PlacedWindow {
  label: string
  monitorName: string | null
}

const nameOf = (target: DisplayTarget) => target?.name ?? null

/**
 * The displays a screen shows on now, the leading one first: those it names
 * that are connected. Naming none, or none that is connected, it goes to a
 * display the control room is not on. A screen whose displays are all away
 * waits for them (none) rather than cover the operator's own; one that names
 * none still opens on the only display there is.
 */
export function displaysFor(monitorNames: string[], desk: Desk) {
  const chosen = monitorNames.flatMap(
    (name) => desk.monitors.find((monitor) => monitor.name === name) ?? [],
  )
  if (chosen.length > 0) return chosen
  const free = chooseProjectionMonitor(
    desk.monitors,
    desk.controlName,
    desk.primaryName,
  )
  if (free) return [free]
  return monitorNames.length > 0 ? [] : [null]
}

/**
 * Which of a screen's windows to close and where to open more, so there is
 * one on each of its displays. Windows already in place are left alone.
 */
export function planWindows(
  windows: PlacedWindow[],
  monitorNames: string[],
  desk: Desk,
): { close: PlacedWindow[]; open: DisplayTarget[] } {
  // The platform will not say what is connected: nothing to judge by.
  if (desk.monitors.length === 0) {
    return { close: [], open: windows.length > 0 ? [] : [null] }
  }
  const targets: DisplayTarget[] = displaysFor(monitorNames, desk)
  // Shown on a display it does not name: whichever connected one its window
  // is already on is as good as another.
  if (!targets.some((target) => target && monitorNames.includes(target.name))) {
    const kept = windows.find(({ monitorName }) =>
      desk.monitors.some((monitor) => monitor.name === monitorName),
    )
    if (kept) {
      return { close: windows.filter((window) => window !== kept), open: [] }
    }
  }
  const names = targets.map(nameOf)
  const taken = windows.map(({ monitorName }) => monitorName)
  return {
    close: windows.filter(({ monitorName }) => !names.includes(monitorName)),
    open: targets.filter((target) => !taken.includes(nameOf(target))),
  }
}
