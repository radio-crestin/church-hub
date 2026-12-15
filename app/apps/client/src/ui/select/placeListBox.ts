/** Kept clear between the list and the window's edges, and the trigger. */
const MARGIN = 8
const GAP = 4
/** Below this much room under the trigger the list opens upward instead, if there is more room above. */
const MIN_ROOM_BELOW = 200
/** About nine rows: a long list scrolls inside rather than filling the window. */
const MAX_HEIGHT = 360
/** Wider than its trigger to fit long labels, but never wider than this. */
const MAX_WIDTH = 400

export interface ListBoxPlace {
  left: number
  minWidth: number
  maxWidth: number
  maxHeight: number
  top?: number
  bottom?: number
}

/**
 * Where the list opens: under the trigger and at least as wide, or above it
 * when there is little room below and more above; always inside the window.
 */
export function placeListBox(
  trigger: DOMRect,
  panelWidth: number,
  viewport: { width: number; height: number },
): ListBoxPlace {
  const roomBelow = viewport.height - trigger.bottom - GAP - MARGIN
  const roomAbove = trigger.top - GAP - MARGIN
  const openUp = roomBelow < MIN_ROOM_BELOW && roomAbove > roomBelow
  const maxWidth = Math.min(
    Math.max(trigger.width, MAX_WIDTH),
    viewport.width - 2 * MARGIN,
  )
  const width = Math.min(Math.max(panelWidth, trigger.width), maxWidth)
  const left = Math.min(
    Math.max(trigger.left, MARGIN),
    viewport.width - MARGIN - width,
  )
  const vertical = openUp
    ? {
        bottom: viewport.height - trigger.top + GAP,
        maxHeight: Math.min(roomAbove, MAX_HEIGHT),
      }
    : { top: trigger.bottom + GAP, maxHeight: Math.min(roomBelow, MAX_HEIGHT) }
  return {
    left,
    minWidth: Math.min(trigger.width, maxWidth),
    maxWidth,
    ...vertical,
  }
}
