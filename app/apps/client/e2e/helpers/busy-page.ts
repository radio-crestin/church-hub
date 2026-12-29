import type { Page } from '@playwright/test'

type BusyWindow = Window & {
  __busy: { isOn: boolean; waiting: (() => void)[] }
}

/**
 * Lets a test hold back what React does when it has time (showing a page's
 * later changes, starting it again), as a computer with too much to do does
 * for a second or more; what the user does is still answered at once. React
 * asks for that time through a MessageChannel. Call before the page opens;
 * returns how to make it busy, and calm again.
 */
export async function canBeBusy(page: Page) {
  await page.addInitScript(() => {
    const busy = { isOn: false, waiting: [] as (() => void)[] }
    Object.assign(window, { __busy: busy })
    window.MessageChannel = class extends MessageChannel {
      constructor() {
        super()
        const post = this.port2.postMessage.bind(this.port2)
        this.port2.postMessage = (message: unknown) => {
          if (busy.isOn) busy.waiting.push(() => post(message))
          else post(message)
        }
      }
    }
  })
  return {
    makeBusy: () =>
      page.evaluate(() => {
        ;(window as unknown as BusyWindow).__busy.isOn = true
      }),
    calmDown: () =>
      page.evaluate(() => {
        const busy = (window as unknown as BusyWindow).__busy
        busy.isOn = false
        for (const goOn of busy.waiting.splice(0)) goOn()
      }),
  }
}
