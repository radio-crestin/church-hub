/**
 * The page area: where the app shows a page, right of the sidebar and below
 * the title bar. AppLayout marks it; a custom page's webview is placed over it.
 */
export const PAGE_AREA_SELECTOR = '[data-page-area]'

/**
 * The page area in CSS pixels of this page's viewport, with the viewport's
 * size: the desktop shell turns both into window pixels (title bar, zoom).
 */
export interface PageArea {
  x: number
  y: number
  width: number
  height: number
  viewportWidth: number
  viewportHeight: number
}

export function measurePageArea(): PageArea {
  const element = document.querySelector(PAGE_AREA_SELECTOR)
  if (!element) throw new Error('No page area to place the page over')
  const { x, y, width, height } = element.getBoundingClientRect()
  return {
    x,
    y,
    width,
    height,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
  }
}
