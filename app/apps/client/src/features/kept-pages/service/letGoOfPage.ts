import { leftPages } from './leftPages'
import type { KeptPage } from '../types'

/** Frees all that a page no longer kept still holds. */
export function letGoOfPage(page: KeptPage): void {
  page.isLetGo = true
  leftPages.delete(page)
  page.stopFollowingScroll()
  page.data?.release()
  page.text?.release()
  for (const free of page.onLetGo) free()
  page.onLetGo.clear()
  for (const box of page.portals.keys()) box.remove()
  page.portals.clear()
  page.scrolled.clear()
  page.playing = []
  page.box.remove()
}
