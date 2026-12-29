import { createLogger } from '~/utils/logger'
import { followScroll } from './followScroll'
import { leftPages } from './leftPages'
import { putPortal } from './placePortal'
import { shownPage } from './shownPage'
import type { KeptPage } from '../types'

const logger = createLogger('app:kept-pages')

/** Puts a page back in the document, as it was left. */
export function showPage(page: KeptPage, slot: HTMLElement): void {
  page.isShown = true
  shownPage.current = page
  leftPages.delete(page)
  // One with a website in it stayed there (hidePage).
  page.box.style.removeProperty('display')
  if (!page.box.isConnected) slot.append(page.box)
  for (const [box, place] of page.portals) putPortal(box, place)

  const outer = slot.closest('[data-page-scroll]')
  // The pages share it: a page opened for the first time starts at its top.
  if (outer && !page.scrolled.has(outer)) page.scrolled.set(outer, [0, 0])
  for (const [area, [top, left]] of page.scrolled) {
    area.scrollTop = top
    area.scrollLeft = left
  }
  followScroll(page, outer)

  for (const video of page.playing) {
    video
      .play()
      .catch((error) => logger.debug('A background did not go on', error))
  }
  page.playing = []
}
