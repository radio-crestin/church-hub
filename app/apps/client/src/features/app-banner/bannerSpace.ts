/** The banner's row (h-14) and bottom border, below the status bar. */
const BANNER_HEIGHT = 'calc(3.5rem + 1px)'

/**
 * Pages keep the banner's height clear at their top (--top-inset,
 * styles.css) from their first paint, though its code loads only once the
 * page shows: the banner fills the space kept for it, and nothing below it
 * moves down as it appears.
 */
export function reserveBannerSpace(): void {
  document.documentElement.style.setProperty(
    '--app-banner-height',
    BANNER_HEIGHT,
  )
}

/** The banner is closed (or never came): pages use the top again. */
export function releaseBannerSpace(): void {
  document.documentElement.style.removeProperty('--app-banner-height')
}
