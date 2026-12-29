import type { KeptPage } from '../types'

/** What each pointer (the mouse, a finger) is pressed on now. */
const pressed = new Map<number, Element>()

/** Follows what is pressed on the pages. Returns what stops it. */
export function watchPresses(): () => void {
  const press = ({ pointerId, target }: PointerEvent) => {
    if (target instanceof Element) pressed.set(pointerId, target)
  }
  const lift = ({ pointerId }: PointerEvent) => pressed.delete(pointerId)
  window.addEventListener('pointerdown', press, true)
  window.addEventListener('pointerup', lift, true)
  window.addEventListener('pointercancel', lift, true)
  return () => {
    window.removeEventListener('pointerdown', press, true)
    window.removeEventListener('pointerup', lift, true)
    window.removeEventListener('pointercancel', lift, true)
    pressed.clear()
  }
}

/**
 * Ends what is dragged in a page just hidden, as the browser does when it
 * takes a press away: out of the document it never hears the release, and a
 * fader would follow the mouse with no button down once its page is back.
 */
export function endPressesIn({ box, portals }: KeptPage): void {
  const boxes = [box, ...portals.keys()]
  for (const [pointerId, target] of pressed) {
    if (!boxes.some((part) => part.contains(target))) continue
    pressed.delete(pointerId)
    target.dispatchEvent(
      new PointerEvent('pointercancel', { pointerId, bubbles: true }),
    )
    // Some drags wait for the mouse's release on the document instead.
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  }
}
