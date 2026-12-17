import { type RefObject, useEffect } from 'react'

/**
 * The scroll wheel moves a control only while it has focus, so scrolling the
 * page never moves a fader. `onStep` gets +1 (up) or -1 (down).
 */
export function useWheelWhileFocused(
  ref: RefObject<HTMLElement | null>,
  onStep: (direction: number, fine: boolean) => void,
  disabled: boolean | undefined,
) {
  useEffect(() => {
    const element = ref.current
    if (!element || disabled) return
    const onWheel = (event: WheelEvent) => {
      if (document.activeElement !== element || event.deltaY === 0) return
      event.preventDefault()
      onStep(event.deltaY < 0 ? 1 : -1, event.shiftKey)
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [ref, onStep, disabled])
}
