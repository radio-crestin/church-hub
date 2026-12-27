import { holdHiddenPage } from '~/features/app-runtime/service/unsavedText'
import { leftPages } from './leftPages'
import { withoutOpenDialogs } from './withoutOpenDialogs'
import type { KeptPage } from '../types'

/**
 * Takes a page out of the document, so it costs no layout and no paint, and
 * no lookup finds it. A page with a website in it stays, undrawn: an iframe
 * moved in the document loads again.
 */
export function hidePage(page: KeptPage): void {
  leftPages.add(page)
  page.text = holdHiddenPage(page.box)
  page.stopFollowingScroll()
  page.playing = [...page.box.querySelectorAll('video')].filter(
    (video) => video.autoplay && video.muted && !video.paused,
  )
  withoutOpenDialogs(page.box, () => {
    if (!page.box.querySelector('iframe')) return page.box.remove()
    page.box.style.display = 'none'
    // Out of the document they stop by themselves.
    for (const media of page.box.querySelectorAll('video')) media.pause()
  })
}
