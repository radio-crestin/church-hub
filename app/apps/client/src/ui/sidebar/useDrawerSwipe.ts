import { type RefObject, useEffect } from 'react'

/**
 * How far in from the left edge a swipe may start to open the menu. Wider
 * than the strip iOS Safari and Android keep for their own back swipe, so a
 * swipe a little further in still opens it when the system takes the edge.
 */
const EDGE_ZONE_PX = 32
/** Movement before the swipe is read as sideways (ours) or not. */
const DECIDE_PX = 10
/** Sideways has to beat up-and-down by this much to be ours. */
const SIDEWAYS_RATIO = 1.2
/** Past this share of its width, the menu settles open (or closed). */
const SETTLE_SHARE = 0.4
/** A flick faster than this (px/ms) settles it whatever the distance. */
const FLICK_SPEED = 0.4

interface DrawerSwipeOptions {
  drawerRef: RefObject<HTMLElement | null>
  overlayRef: RefObject<HTMLElement | null>
  isOpen: boolean
  setOpen: (open: boolean) => void
  /** Off where the menu is no drawer (a tablet or a computer). */
  enabled: boolean
}

/**
 * Whether the touch starts on something that goes sideways itself: a list that
 * scrolls, or what every drag on it is for (a fader, a page's preview).
 */
function startsOnSidewaysDrag(target: EventTarget | null): boolean {
  for (
    let element = target instanceof Element ? target : null;
    element;
    element = element.parentElement
  ) {
    const { overflowX, touchAction } = getComputedStyle(element)
    if (touchAction === 'none') return true
    if (
      (overflowX === 'auto' || overflowX === 'scroll') &&
      element.scrollWidth > element.clientWidth
    ) {
      return true
    }
  }
  return false
}

/**
 * The phone's menu follows the finger: a swipe from the left edge pulls it
 * open, a swipe to the left on it (or its overlay) pushes it closed. While the
 * finger is down the menu sits exactly under it; once it lifts, the menu's own
 * transition settles it open or closed, by how far and how fast it went.
 */
export function useDrawerSwipe({
  drawerRef,
  overlayRef,
  isOpen,
  setOpen,
  enabled,
}: DrawerSwipeOptions): void {
  useEffect(() => {
    const drawer = drawerRef.current
    if (!enabled || !drawer) return

    let start: { x: number; y: number; time: number } | null = null
    let sideways = false
    let last = { x: 0, time: 0 }
    let speed = 0

    const offsetFor = (x: number) => {
      const width = drawer.offsetWidth
      const moved = x - (start?.x ?? x)
      return Math.min(0, Math.max(-width, isOpen ? moved : moved - width))
    }

    const follow = (offset: number) => {
      drawer.style.transition = 'none'
      drawer.style.translate = `${offset}px 0`
      const overlay = overlayRef.current
      if (overlay) {
        overlay.style.transition = 'none'
        overlay.style.opacity = String(1 + offset / drawer.offsetWidth)
      }
    }

    const letGo = () => {
      drawer.style.transition = ''
      drawer.style.translate = ''
      const overlay = overlayRef.current
      if (overlay) {
        overlay.style.transition = ''
        overlay.style.opacity = ''
      }
    }

    const reset = () => {
      start = null
      sideways = false
      speed = 0
    }

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return reset()
      const touch = event.touches[0]
      const onMenu =
        drawer.contains(event.target as Node) ||
        overlayRef.current?.contains(event.target as Node)
      const fromEdge = touch.clientX <= EDGE_ZONE_PX
      if (isOpen ? !onMenu : !fromEdge || startsOnSidewaysDrag(event.target))
        return reset()
      start = { x: touch.clientX, y: touch.clientY, time: event.timeStamp }
      last = { x: touch.clientX, time: event.timeStamp }
    }

    const onTouchMove = (event: TouchEvent) => {
      if (!start) return
      const touch = event.touches[0]
      const dx = touch.clientX - start.x
      const dy = touch.clientY - start.y
      if (!sideways) {
        if (Math.abs(dx) < DECIDE_PX && Math.abs(dy) < DECIDE_PX) return
        const towardsSettling = isOpen ? dx < 0 : dx > 0
        if (!towardsSettling || Math.abs(dx) < Math.abs(dy) * SIDEWAYS_RATIO)
          return reset()
        sideways = true
      }
      // Ours now: the page under it does not scroll along.
      event.preventDefault()
      const elapsed = event.timeStamp - last.time
      if (elapsed > 0) speed = (touch.clientX - last.x) / elapsed
      last = { x: touch.clientX, time: event.timeStamp }
      follow(offsetFor(touch.clientX))
    }

    const onTouchEnd = (event: TouchEvent) => {
      if (!start || !sideways) return reset()
      const touch = event.changedTouches[0]
      const shown = 1 + offsetFor(touch.clientX) / drawer.offsetWidth
      const flicked = Math.abs(speed) > FLICK_SPEED
      const open = flicked
        ? speed > 0
        : isOpen
          ? shown > 1 - SETTLE_SHARE
          : shown > SETTLE_SHARE
      letGo()
      if (open !== isOpen) setOpen(open)
      reset()
    }

    const onTouchCancel = () => {
      if (sideways) letGo()
      reset()
    }

    document.addEventListener('touchstart', onTouchStart, { passive: true })
    document.addEventListener('touchmove', onTouchMove, { passive: false })
    document.addEventListener('touchend', onTouchEnd)
    document.addEventListener('touchcancel', onTouchCancel)
    return () => {
      document.removeEventListener('touchstart', onTouchStart)
      document.removeEventListener('touchmove', onTouchMove)
      document.removeEventListener('touchend', onTouchEnd)
      document.removeEventListener('touchcancel', onTouchCancel)
      letGo()
    }
  }, [drawerRef, overlayRef, isOpen, setOpen, enabled])
}
