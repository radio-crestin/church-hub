import { type RefObject, useEffect, useRef } from 'react'

interface ZoomInput {
  /** Zooms by a factor, around a place on the screen (clientX) when there is one. */
  zoomBy: (factor: number, clientX?: number) => void
  /** Shows the whole again. */
  zoomToFit: () => void
}

/** WebKit's own pinch event (a Mac's trackpad in Safari and in the Mac app, fingers on iOS). */
interface GestureEvent extends UIEvent {
  scale: number
  clientX: number
}

/** How fast Ctrl/Cmd + scroll zooms; a trackpad's pinch comes as the same event, in small steps. */
const WHEEL_ZOOM = 0.005
/** A mouse wheel's notch is 100 or more: one never zooms more than about 1.6 times. */
const MAX_WHEEL = 100

const KEYS: Record<string, 'in' | 'out' | 'fit'> = {
  '+': 'in',
  '=': 'in',
  '-': 'out',
  _: 'out',
  '0': 'fit',
}

const spread = ([a, b]: TouchList | Touch[]) =>
  Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY)
const middle = ([a, b]: TouchList | Touch[]) => (a!.clientX + b!.clientX) / 2

/**
 * Zooms what `area` shows in place of the browser's page zoom, while the
 * pointer or the focus is in it: Ctrl or Cmd with the wheel or with + - 0, a
 * trackpad's pinch and two fingers on a touch screen. Elsewhere the page zoom
 * stays the browser's.
 */
export function useZoomInput(
  area: RefObject<HTMLElement | null>,
  input: ZoomInput,
): void {
  const latest = useRef(input)
  latest.current = input

  useEffect(() => {
    const element = area.current
    if (!element) return
    // Not React's handlers: those can't keep the browser from zooming the page.
    const controller = new AbortController()
    const options = { passive: false, signal: controller.signal }
    const zoomBy = (factor: number, x?: number) =>
      latest.current.zoomBy(factor, x)

    element.addEventListener(
      'wheel',
      (event) => {
        if (!event.ctrlKey && !event.metaKey) return
        event.preventDefault()
        const delta = Math.max(-MAX_WHEEL, Math.min(MAX_WHEEL, event.deltaY))
        zoomBy(Math.exp(-delta * WHEEL_ZOOM), event.clientX)
      },
      options,
    )

    const hasGestures = 'GestureEvent' in window
    let last = 1
    const onGesture = (event: Event) => {
      event.preventDefault()
      const { type, scale, clientX } = event as GestureEvent
      if (type === 'gesturechange') zoomBy(scale / last, clientX)
      last = type === 'gesturechange' ? scale : 1
    }
    element.addEventListener('gesturestart', onGesture, options)
    element.addEventListener('gesturechange', onGesture, options)

    let apart = 0
    element.addEventListener(
      'touchstart',
      ({ touches }) => {
        apart = touches.length === 2 ? spread(touches) : 0
      },
      options,
    )
    element.addEventListener(
      'touchmove',
      (event) => {
        if (event.touches.length !== 2) return
        if (event.cancelable) event.preventDefault()
        if (hasGestures) return
        const now = spread(event.touches)
        if (apart > 0) zoomBy(now / apart, middle(event.touches))
        apart = now
      },
      options,
    )

    window.addEventListener(
      'keydown',
      (event) => {
        const action = KEYS[event.key]
        if (!action || event.altKey || !(event.ctrlKey || event.metaKey)) return
        if (
          !element.matches(':hover') &&
          !element.contains(document.activeElement)
        )
          return
        event.preventDefault()
        event.stopPropagation()
        if (action === 'fit') latest.current.zoomToFit()
        else zoomBy(action === 'in' ? 2 : 0.5)
      },
      { capture: true, signal: controller.signal },
    )
    return () => controller.abort()
  }, [area])
}
