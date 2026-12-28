import { holdHiddenPage } from '~/features/app-runtime/service/unsavedText'
import { leftPages } from './leftPages'
import { takePortalAway } from './placePortal'
import { withoutOpenDialogs } from './withoutOpenDialogs'
import type { KeptPage } from '../types'
import { staysInDocument } from '../utils/staysInDocument'

/**
 * Takes a page out of the document, so it costs no layout and no paint, and
 * no lookup finds it; one with a website in it may stay, undrawn.
 */
export function hidePage(page: KeptPage): void {
  leftPages.add(page)
  // Left again before it ran, it still holds what it held.
  page.text ??= holdHiddenPage(page.box)
  page.stopFollowingScroll()
  page.playing = [...page.box.querySelectorAll('video')].filter(
    (video) => video.autoplay && video.muted && !video.paused,
  )
  withoutOpenDialogs(page.box, () => {
    if (!staysInDocument(page.box)) return page.box.remove()
    page.box.style.display = 'none'
    // Out of the document they stop by themselves.
    for (const media of page.box.querySelectorAll('video')) media.pause()
  })
  // Portals take their boxes away themselves, unless the page never ran.
  for (const [box, place] of page.portals) takePortalAway(box, place)
}
