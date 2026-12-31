/** The most a browser enlarges a page: with a zoom of its own, it has less left. */
const LARGEST_ZOOM = 500
/** The widest the desktop app draws a page (app/tauri/src/web_page/section.rs). */
const WIDEST = 9600

/**
 * The least of a page's width or height a section takes, one of the two: the
 * projector still fills itself with that, and it stays sharp.
 */
export const smallestSection = (screenWidth: number, zoom: number) =>
  Math.min(1, Math.max(zoom / LARGEST_ZOOM, screenWidth / WIDEST))
