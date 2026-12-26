import type { Page } from '@playwright/test'

/**
 * Watches, on every frame from now on, where the sidebar's rows, groups and
 * footer and the page beside it are, and how far the list and the window are
 * scrolled. The returned function stops it and gives what moved: an empty
 * list when nothing did. A submenu's own rows are left out.
 */
export async function watchForShifts(
  page: Page,
): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const sidebar = document.querySelector('[data-testid="main-sidebar"]')!
    const list = sidebar.querySelector('[data-testid="sidebar-pages"]')!
    const watched = [
      sidebar,
      document.querySelector('main')!,
      ...sidebar.querySelectorAll('nav, nav > *, nav ~ *, section, a, button'),
    ].filter((el) => !el.closest('[data-sidebar-submenu]'))
    const placeOf = (el: Element) => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return [x, y, width, height].map(Math.round).join(' ')
    }
    const scrolled = () => `${list.scrollTop} ${window.scrollY}`
    const nameOf = (el: Element) =>
      el.getAttribute('data-testid') ??
      el.getAttribute('aria-label') ??
      el.tagName.toLowerCase()
    const were = new Map(watched.map((el) => [el, placeOf(el)]))
    const scrollWas = scrolled()
    const moved = new Set<string>()
    const seen = window as unknown as { stopWatching: () => string[] }
    const look = () => {
      for (const [el, was] of were) {
        const now = el.isConnected ? placeOf(el) : was
        if (now !== was) moved.add(`${nameOf(el)}: ${was} → ${now}`)
      }
      if (scrolled() !== scrollWas) {
        moved.add(`scroll: ${scrollWas} → ${scrolled()}`)
      }
    }
    let frame = requestAnimationFrame(function next() {
      look()
      frame = requestAnimationFrame(next)
    })
    seen.stopWatching = () => {
      cancelAnimationFrame(frame)
      look()
      return [...moved]
    }
  })
  return () =>
    page.evaluate(() =>
      (window as unknown as { stopWatching: () => string[] }).stopWatching(),
    )
}
