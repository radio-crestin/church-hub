import type { Page } from '@playwright/test'

/**
 * dnd-kit works on two timers nothing on the page shows, and Playwright is
 * quicker than both where no trace slows it down. Each wait here is a timer of
 * the same length set after dnd-kit's own, so it ends after it.
 */
const afterTimer = (page: Page, ms: number) =>
  page.evaluate((wait) => new Promise((done) => setTimeout(done, wait)), ms)

/** A row was picked up with Space: the arrows move it from the next timer on. */
export const dragHearsKeys = (page: Page) => afterTimer(page, 0)

/** A dragged row was let go: for 50 ms every click on the page is dropped, as the drag's own. */
export const dragLetsClicksThrough = (page: Page) => afterTimer(page, 50)
