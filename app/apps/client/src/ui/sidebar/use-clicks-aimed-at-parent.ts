import {
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useLayoutEffect,
  useRef,
} from 'react'

/** A press this soon after hovering opened the submenu was aimed before it did. */
const AIMED_BEFORE_MS = 500

/**
 * At the end of the sidebar, opening a submenu slides its rows under a
 * pointer that was on the parent. A click pressed on the parent's link or
 * its toggle, or where they were a moment ago, goes to them, whatever it is
 * let go on. Returns the handlers for the element around both (`areaRef`).
 */
export function useClicksAimedAtParent(
  areaRef: RefObject<HTMLElement | null>,
  openedByHover: boolean,
) {
  const parentWas = useRef<{
    places: { control: HTMLElement; box: DOMRect }[]
    until: number
  }>(undefined)
  const aimedAt = useRef<HTMLElement>(undefined)
  useLayoutEffect(() => {
    // The toggle first: it lies over the link.
    const controls = ['button', 'a'].flatMap(
      (tag) =>
        areaRef.current?.firstElementChild?.querySelector<HTMLElement>(tag) ??
        [],
    )
    parentWas.current = openedByHover
      ? {
          places: controls.map((control) => ({
            control,
            box: control.getBoundingClientRect(),
          })),
          until: performance.now() + AIMED_BEFORE_MS,
        }
      : undefined
  }, [areaRef, openedByHover])

  return {
    onPointerDownCapture: (event: PointerEvent) => {
      const target = event.target as HTMLElement
      const was = parentWas.current
      const isOnParent = areaRef.current?.firstElementChild?.contains(target)
      if (isOnParent) {
        aimedAt.current = target.closest<HTMLElement>('a, button') ?? undefined
      } else {
        aimedAt.current =
          was && performance.now() < was.until
            ? was.places.find(({ box }) => isIn(box, event))?.control
            : undefined
      }
    },
    onClickCapture: (event: MouseEvent) => {
      // No detail: from the keyboard, or the click passed on below.
      if (event.detail === 0) return
      const control = aimedAt.current
      aimedAt.current = undefined
      if (!control || control.contains(event.target as Node)) return
      event.preventDefault()
      event.stopPropagation()
      control.click()
    },
  }
}

const isIn = (box: DOMRect, { clientX, clientY }: PointerEvent) =>
  clientX >= box.left &&
  clientX <= box.right &&
  clientY >= box.top &&
  clientY <= box.bottom
