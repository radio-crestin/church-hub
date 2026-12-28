import type { Page } from '@playwright/test'

/** A press on a button, by the page's clock: when the browser got it, and when the page got to it. */
interface Tap {
  pressedAt: number
  handledAt: number
}

/** Records every press on a button from now on. */
export async function logTaps(page: Page, testId: string): Promise<void> {
  await page.getByTestId(testId).evaluate((button) => {
    const taps: Tap[] = []
    Object.assign(window, { taps })
    button.addEventListener('click', (event) =>
      taps.push({ pressedAt: event.timeStamp, handledAt: performance.now() }),
    )
  })
}

export const loggedTaps = (page: Page) =>
  page.evaluate(() => (window as unknown as { taps: Tap[] }).taps)

/** Presses the mouse where it is. Down and up leave together, so a page held up holds up neither. */
export async function pressMouse(page: Page): Promise<void> {
  await Promise.all([page.mouse.down(), page.mouse.up()])
}

/** Keeps the page busy from now until `ms` after the next press reaches it, as a slow computer does. */
export async function holdPageUpAtNextPress(
  page: Page,
  ms: number,
): Promise<void> {
  await page.evaluate((ms) => {
    const { scheduling } = navigator as unknown as {
      scheduling: { isInputPending(): boolean }
    }
    setTimeout(() => {
      const giveUp = performance.now() + 10_000
      while (!scheduling.isInputPending() && performance.now() < giveUp);
      const until = performance.now() + ms
      while (performance.now() < until);
    })
  }, ms)
}
