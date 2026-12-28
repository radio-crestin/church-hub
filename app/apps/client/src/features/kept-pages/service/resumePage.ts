import { takePortalAway } from './placePortal'
import type { KeptPage } from '../types'

/** A page back on screen runs again: what was held for it is its own again. */
export function resumePage(page: KeptPage): void {
  page.text?.release()
  page.text = null
  for (const [box, place] of page.portals) {
    if (place.isOpen) continue
    // What it no longer shows, now that it caught up with what changed.
    takePortalAway(box, place)
    page.portals.delete(box)
  }
}
