import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { smoothScrollTo } from '~/ui/scroll/smoothScrollTo'

/**
 * The row that visually follows `element`, even across group boundaries.
 *
 * On the program page the last slide of a song is followed by the next item's
 * card, not by a sibling — so when there is no next sibling we climb until we
 * find one, stopping at the scroll container.
 */
function findAdjacentRow(
  element: HTMLElement,
  container: HTMLElement,
  direction: 'next' | 'previous',
): HTMLElement | null {
  const key =
    direction === 'next' ? 'nextElementSibling' : 'previousElementSibling'
  let node: HTMLElement | null = element
  while (node && node !== container) {
    const sibling = node[key] as HTMLElement | null
    if (sibling) return sibling
    node = node.parentElement
  }
  return null
}

/** How far to scroll so the live row and the one after it are both on screen. */
function distanceToPresented(
  container: HTMLElement,
  element: HTMLElement,
): number {
  const containerTop = container.getBoundingClientRect().top
  const viewportHeight = container.clientHeight
  /** Offset of an element's edge from the container's visible top. */
  const offsetTop = (el: HTMLElement) =>
    el.getBoundingClientRect().top - containerTop
  const offsetBottom = (el: HTMLElement) =>
    el.getBoundingClientRect().bottom - containerTop

  const previous = findAdjacentRow(element, container, 'previous')
  const next = findAdjacentRow(element, container, 'next')

  // Preferred: one row of context above the live one.
  let delta = offsetTop(previous ?? element)

  // Required: the next row has to be on screen too.
  if (next) {
    delta = Math.max(delta, offsetBottom(next) - viewportHeight)
  }

  // Inviolable: the live row's own top stays visible. Applied last, so a tall
  // live row keeps its top and the look-ahead gets whatever room is left.
  return Math.min(delta, offsetTop(element))
}

/**
 * Animates the container to the live row, measuring it again on every frame
 * so a row that grows or a group that collapses mid-scroll is still landed on.
 */
function alignToPresented(
  containerRef: React.RefObject<HTMLElement | null>,
  targetRef: React.RefObject<HTMLElement | null>,
) {
  const container = containerRef.current
  if (!container || !targetRef.current) return
  smoothScrollTo(container, () => {
    const element = targetRef.current
    if (!element?.isConnected) return container.scrollTop
    return container.scrollTop + distanceToPresented(container, element)
  })
}

/**
 * Keeps the row that is on the projector in view, together with what comes
 * after it.
 *
 * Two things matter while running a service, in this order: seeing the live row
 * from its top, and seeing the NEXT one so you know what you are walking into.
 * So the scroll is chosen as a range rather than a single position — park the
 * previous row at the top for context, but scroll further if that would leave
 * the next row below the fold, and never so far that the live row's own top is
 * pushed off.
 *
 * The alignment runs more than once on purpose. Crossing from one program item
 * into the next collapses the item being left behind, which removes height
 * *above* the live row and yanks it upward — a layout shift that lands after
 * the first pass has already measured. Re-aligning until the geometry stops
 * moving is what keeps that from stranding the live row above the fold.
 *
 * Used by every list that follows the projection — the program items panel, the
 * Programe panel, the song slide rails, the live program item panel — so they
 * all move alike.
 *
 * @param containerRef The scrolling element.
 * @param targetRef The live row inside it.
 * @param key Re-runs the scroll whenever it changes (the live position).
 */
export function useFollowPresentedScroll(
  containerRef: React.RefObject<HTMLElement | null>,
  targetRef: React.RefObject<HTMLElement | null>,
  key: unknown,
): void {
  useEffectOnChange(() => {
    // Deliberately NOT guarded on the refs being set yet. Crossing into another
    // program item collapses one item and expands another, so at the moment the
    // live position changes the new row has not mounted — bailing here would
    // skip the scroll entirely and never run again, because the key is already
    // current. The passes below re-read the refs when they fire.
    //
    // The first pass starts the scroll at once when the row is already there
    // (the next slide of the same song); the second catches the auto-expand
    // revealing it; the later ones the collapse of the item we just left. A
    // pass for the place already being scrolled to just lets it carry on.
    const timers = [0, 100, 320, 600].map((delay) =>
      setTimeout(() => alignToPresented(containerRef, targetRef), delay),
    )

    return () => {
      for (const timer of timers) clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, containerRef, targetRef])
}
