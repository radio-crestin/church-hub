import type { Page } from '@playwright/test'

interface Point {
  x: number
  y: number
}

/** A real finger (Chromium's touch input) down at `from` and moved to `to`, there until lifted. */
export async function dragFinger(page: Page, from: Point, to: Point) {
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] })
  await touch('touchStart', from)
  const steps = 10
  for (let step = 1; step <= steps; step++) {
    await touch('touchMove', {
      x: from.x + ((to.x - from.x) * step) / steps,
      y: from.y + ((to.y - from.y) * step) / steps,
    })
  }
  return {
    lift: async () => {
      await touch('touchEnd')
      await cdp.detach()
    },
  }
}
