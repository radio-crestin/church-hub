import {
  PAGE_WINDOW_MIN_SIZE,
  PAGE_WINDOW_SHARE,
  type WindowBounds,
} from './windowBounds'

/**
 * A window that fills `share` of a work area (the monitor minus its taskbar,
 * dock or menu bar) in width and height, centred on it. Never smaller than
 * {@link PAGE_WINDOW_MIN_SIZE}, unless the work area itself is, and never
 * larger than the work area.
 */
export function centredWindowBounds(
  workArea: WindowBounds,
  share: number = PAGE_WINDOW_SHARE,
): WindowBounds {
  const width = fit(
    workArea.width * share,
    PAGE_WINDOW_MIN_SIZE.width,
    workArea.width,
  )
  const height = fit(
    workArea.height * share,
    PAGE_WINDOW_MIN_SIZE.height,
    workArea.height,
  )
  return {
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + (workArea.height - height) / 2),
    width,
    height,
  }
}

function fit(wanted: number, min: number, max: number): number {
  return Math.round(Math.min(Math.max(wanted, min), max))
}
