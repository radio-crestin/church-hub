/** Kept clear between a menu and the window's edges. */
const MARGIN = 8

interface Size {
  width: number
  height: number
}

interface Viewport {
  width: number
  height: number
}

export interface MenuPlacement {
  top: number
  left: number
  maxHeight: number
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

/**
 * Places a menu so all of it stays on screen. It opens to the right of and
 * below `start`; where that would run off an edge it opens the other way from
 * `end` (the cursor itself, or the far side of the parent menu for a submenu),
 * and failing that it is pushed back inside the window.
 */
function placeAxis(
  start: number,
  end: number,
  size: number,
  room: number,
): number {
  if (start + size <= room - MARGIN) return start
  if (end - size >= MARGIN) return end - size
  return clamp(start, MARGIN, room - MARGIN - size)
}

/** A menu opened at the pointer (or at a row, from the keyboard). */
export function placeMenuAtPoint(
  point: { x: number; y: number },
  size: Size,
  viewport: Viewport,
): MenuPlacement {
  const maxHeight = viewport.height - MARGIN * 2
  const height = Math.min(size.height, maxHeight)
  return {
    left: placeAxis(point.x, point.x, size.width, viewport.width),
    top: placeAxis(point.y, point.y, height, viewport.height),
    maxHeight,
  }
}

/**
 * A submenu beside the row that opens it: to its right, or to its left when
 * the right has no room, lined up with the row's top.
 */
export function placeSubmenu(
  row: { top: number; bottom: number; left: number; right: number },
  size: Size,
  viewport: Viewport,
): MenuPlacement {
  const maxHeight = viewport.height - MARGIN * 2
  const height = Math.min(size.height, maxHeight)
  // The panel's own padding, so its first row sits level with the parent row.
  const PANEL_PADDING = 4
  return {
    left: placeAxis(row.right, row.left, size.width, viewport.width),
    top: placeAxis(
      row.top - PANEL_PADDING,
      row.bottom + PANEL_PADDING,
      height,
      viewport.height,
    ),
    maxHeight,
  }
}
