import type { Page } from '@playwright/test'

/**
 * Watches, on every frame from now on, where the sidebar's rows, groups and
 * footer and the page beside it are. The rows and groups after `[data-testid]`
 * `opener` may move up and down meanwhile, and its own group may grow. The
 * returned function stops it and gives what else moved, and what isn't back in
 * its place: an empty list when nothing did. Places in the list are counted
 * from its first row, so scrolling it moves none. A submenu's own rows are
 * left out.
 */
export async function watchForShifts(
  page: Page,
  opener: string,
): Promise<() => Promise<string[]>> {
  await page.evaluate((openerId) => {
    const sidebar = document.querySelector('[data-testid="main-sidebar"]')!
    const list = sidebar.querySelector('[data-testid="sidebar-pages"]')!
    const opener = sidebar.querySelector(`[data-testid="${openerId}"]`)!
    const watched = [
      sidebar,
      document.querySelector('main')!,
      ...sidebar.querySelectorAll('nav, nav > *, nav ~ *, section, a, button'),
    ].filter((el) => !el.closest('[data-sidebar-submenu]'))
    const placeOf = (el: Element) => {
      const { x, y, width, height } = el.getBoundingClientRect()
      const scrolled = el !== list && list.contains(el) ? list.scrollTop : 0
      return [x, width, y + scrolled, height].map(Math.round)
    }
    /** How much of its place must hold while the submenu opens and closes. */
    const heldOf = (el: Element) => {
      if (!list.contains(el) || el === list) return 4
      if (el.contains(opener)) return 3
      const after = Node.DOCUMENT_POSITION_FOLLOWING
      return opener.compareDocumentPosition(el) & after ? 2 : 4
    }
    const nameOf = (el: Element) =>
      el.getAttribute('data-testid') ??
      el.getAttribute('aria-label') ??
      el.tagName.toLowerCase()
    const were = watched.map((el) => ({
      el,
      was: placeOf(el),
      held: el === opener ? 4 : heldOf(el),
    }))
    const windowWas = window.scrollY
    const moved = new Set<string>()
    const seen = window as unknown as { stopWatching: () => string[] }
    const look = (whole: boolean) => {
      for (const { el, was, held } of were) {
        if (!el.isConnected) continue
        const now = placeOf(el)
        if (was.some((at, i) => (whole || i < held) && at !== now[i])) {
          moved.add(`${nameOf(el)}: ${was} → ${now}`)
        }
      }
      if (window.scrollY !== windowWas) moved.add('the page scrolled')
    }
    let frame = requestAnimationFrame(function next() {
      look(false)
      frame = requestAnimationFrame(next)
    })
    seen.stopWatching = () => {
      cancelAnimationFrame(frame)
      look(true)
      return [...moved]
    }
  }, opener)
  return () =>
    page.evaluate(() =>
      (window as unknown as { stopWatching: () => string[] }).stopWatching(),
    )
}
