import { leftPages } from './leftPages'
import { takePortalAway } from './placePortal'
import { shownPage } from './shownPage'
import type { KeptPage } from '../types'

/** Frees all that a page no longer kept still holds. */
export function letGoOfPage(page: KeptPage): void {
  page.isLetGo = true
  leftPages.delete(page)
  if (shownPage.current === page) shownPage.current = null
  page.stopFollowingScroll()
  page.data?.release()
  page.text?.release()
  for (const free of page.onLetGo) free()
  page.onLetGo.clear()
  for (const [box, place] of page.portals) takePortalAway(box, place)
  page.portals.clear()
  page.scrolled.clear()
  page.playing = []
  page.box.remove()
}
