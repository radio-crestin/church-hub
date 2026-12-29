import { type RefObject, useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'

import {
  arrangeBar,
  type BarArrangement,
  type BarWidths,
  YIELDING_PARTS,
} from '../../utils/arrangeBar'

/** The space between two parts of the bar (its gap-x-2). */
const GAP = 8

const ONE_ROW: BarArrangement = {
  agent: true,
  configuration: true,
  changes: true,
  clipboard: true,
}

const isSame = (a: BarArrangement, b: BarArrangement) =>
  YIELDING_PARTS.every((part) => a[part] === b[part])

/**
 * What the control bar shows at its width (arrangeBar). Its parts are the
 * elements marked `data-bar-part`; one with no room stays there unseen, so
 * its width is known when there is room again.
 */
export function useBarArrangement(
  barRef: RefObject<HTMLElement | null>,
): BarArrangement {
  const [arrangement, setArrangement] = useState(ONE_ROW)

  useLayoutEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const partsOf = () => [
      ...bar.querySelectorAll<HTMLElement>('[data-bar-part]'),
    ]
    const measure = () => {
      // A page kept while another is shown has no size.
      if (bar.clientWidth === 0) return
      const { paddingLeft, paddingRight } = getComputedStyle(bar)
      const widths: BarWidths = {
        bar:
          bar.clientWidth -
          Number.parseFloat(paddingLeft) -
          Number.parseFloat(paddingRight),
        mixer: 0,
        configuration: 0,
        history: 0,
        clipboard: 0,
        listen: 0,
        changes: 0,
        agent: 0,
        more: 0,
      }
      for (const part of partsOf()) {
        const name = part.dataset.barPart as Exclude<keyof BarWidths, 'bar'>
        widths[name] = part.offsetWidth + GAP
      }
      const next = arrangeBar(widths)
      setArrangement((now) => (isSame(now, next) ? now : next))
    }

    // Before the next paint, so a button never flashes where it doesn't fit.
    const sizes = new ResizeObserver(() => flushSync(measure))
    const watched = new Set<HTMLElement>()
    const watch = () => {
      const parts = partsOf()
      for (const part of parts) {
        if (!watched.has(part)) sizes.observe(part)
        watched.add(part)
      }
      for (const part of watched) {
        if (parts.includes(part)) continue
        sizes.unobserve(part)
        watched.delete(part)
        measure()
      }
    }
    // The view puts its own part in the bar after the bar is there, and changes it.
    const contents = new MutationObserver(watch)
    contents.observe(bar, { childList: true, subtree: true })
    sizes.observe(bar)
    watch()
    measure()
    return () => {
      contents.disconnect()
      sizes.disconnect()
    }
  }, [barRef])

  return arrangement
}
