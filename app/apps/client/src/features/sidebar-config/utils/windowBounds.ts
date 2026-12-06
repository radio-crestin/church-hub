/** A rectangle on the desktop, in logical pixels. */
export interface WindowBounds {
  x: number
  y: number
  width: number
  height: number
}

/** The share of the work area a page window fills when it first opens. */
export const PAGE_WINDOW_SHARE = 0.8

/** The smallest a page window opens at, when the work area has room for it. */
export const PAGE_WINDOW_MIN_SIZE = { width: 640, height: 480 }

/**
 * Converts a rectangle Tauri reports in physical pixels to logical ones, the
 * unit window creation options are written in.
 */
export function toLogicalBounds(
  position: { x: number; y: number },
  size: { width: number; height: number },
  scaleFactor: number,
): WindowBounds {
  const scale = scaleFactor || 1
  return {
    x: Math.round(position.x / scale),
    y: Math.round(position.y / scale),
    width: Math.round(size.width / scale),
    height: Math.round(size.height / scale),
  }
}
