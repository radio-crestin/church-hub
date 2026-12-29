import type { KeptPage } from '../types'

/**
 * Notes where each area of a shown page is scrolled to, as it scrolls: a page
 * taken out of the document forgets it. `outer` is the layout's own scrolling
 * area, which every page shares (a phone's page scrolls there).
 */
export function followScroll(page: KeptPage, outer: Element | null): void {
  const root = outer ?? page.box
  const note = ({ target }: Event) => {
    if (!(target instanceof Element)) return
    if (target !== outer && !page.box.contains(target)) return
    page.scrolled.set(target, [target.scrollTop, target.scrollLeft])
  }
  const options = { capture: true, passive: true }
  root.addEventListener('scroll', note, options)
  page.stopFollowingScroll = () => {
    root.removeEventListener('scroll', note, options)
    for (const area of page.scrolled.keys()) {
      if (area !== outer && !page.box.contains(area)) {
        page.scrolled.delete(area)
      }
    }
  }
}
