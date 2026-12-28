import { type RefObject, useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'

import {
  arrangeBar,
  type BarArrangement,
  type BarWidths,
} from '../../utils/arrangeBar'

/** The space between two parts of the bar (its gap-x-2). */
const GAP = 8
/** Kept free in the row, for the lines between its groups. */
const SPARE = 12

/** The least the terminals' tabs need. */
const GROWING_TABS = 240

const ONE_ROW: BarArrangement = {
  viewsAbove: false,
  tabsBelow: false,
  showsHistory: true,
  showsClipboard: true,
  showsPanes: true,
  showsAgent: true,
}

const isSame = (a: BarArrangement, b: BarArrangement) =>
  (Object.keys(a) as (keyof BarArrangement)[]).every((key) => a[key] === b[key])

/**
 * What the control bar shows at its width (arrangeBar). Its parts are the
 * elements marked `data-bar-part`; one with no room stays there unseen, so
 * its width is known when there is room again. `isMeasured`: false on a
 * phone, where the bar is rows. `tabsGrow`: the view's tabs take all the
 * room left (the terminals').
 */
export function useBarArrangement(
  barRef: RefObject<HTMLElement | null>,
  isMeasured: boolean,
  tabsGrow: boolean,
): BarArrangement {
  const [arrangement, setArrangement] = useState(ONE_ROW)

  useLayoutEffect(() => {
    const bar = barRef.current
    if (!bar || !isMeasured) return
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
          Number.parseFloat(paddingRight) -
          SPARE,
        mixer: 0,
        views: 0,
        tabs: tabsGrow ? GROWING_TABS + GAP : 0,
        tools: 0,
        agent: 0,
        history: 0,
        clipboard: 0,
        panes: 0,
        more: 0,
      }
      for (const part of partsOf()) {
        const name = part.dataset.barPart as Exclude<keyof BarWidths, 'bar'>
        widths[name] = part.offsetWidth + GAP
      }
      const next = arrangeBar(widths, tabsGrow)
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
  }, [barRef, isMeasured, tabsGrow])

  return isMeasured ? arrangement : ONE_ROW
}
