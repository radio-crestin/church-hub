import { type BrowserContext, expect } from '@playwright/test'

import { round } from './sidecar-probe'
import { openMeteredWindow, windowMark } from './window-meter'

/** What opening the template picker cost its window's main thread. */
export interface PickerOpenUse {
  /** From the click until the main thread was quiet again. */
  openMs: number
  longTasks: number
  longestTaskMs: number
  recalcStyleMs: number
  recalcStyles: number
  layoutMs: number
}

const QUIET_MS = 1_000
const QUIET_TIMEOUT_MS = 60_000
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Opens a presentation's template picker, whose thumbnails each fit a
 * slide's text, and measures the main thread until no long task came for
 * a second. A page-wide restyle on every DOM change (#465's `:root:has()`)
 * froze it for ~13 s.
 */
export async function openTemplatePicker(
  context: BrowserContext,
  scheduleId: number,
): Promise<PickerOpenUse> {
  const meter = await openMeteredWindow(
    context,
    'presentation',
    `/schedules/${scheduleId}`,
  )
  const { page, cdp } = meter
  try {
    const open = page.getByTestId('schedule-template-picker')
    await expect(open).toBeVisible({ timeout: 30_000 })
    // The page's own start is not the picker's.
    await sleep(2_000)
    const from = await windowMark(meter)
    const counts = async () => {
      const { metrics } = await cdp.send('Performance.getMetrics')
      return metrics.find((m) => m.name === 'RecalcStyleCount')?.value ?? 0
    }
    const recalcsFrom = await counts()
    const clickedAt = Date.now()
    await open.click()
    await expect(
      page.getByTestId('schedule-template-picker-dialog'),
    ).toBeVisible()
    await expect(
      page.locator('[data-testid^="template-choice-"]').first(),
    ).toBeVisible({ timeout: QUIET_TIMEOUT_MS })
    // Quiet: no new long task for a second (the thumbnails are drawn).
    let seen = from.longTasks.length
    let quietSince = Date.now()
    while (Date.now() - quietSince < QUIET_MS) {
      if (Date.now() - clickedAt > QUIET_TIMEOUT_MS) {
        throw new Error('the template picker never went quiet')
      }
      await sleep(100)
      const now = await page.evaluate(() => window.__longTasks?.length ?? 0)
      if (now !== seen) {
        seen = now
        quietSince = Date.now()
      }
    }
    const to = await windowMark(meter)
    const tasks = to.longTasks.slice(from.longTasks.length)
    return {
      openMs: quietSince - clickedAt,
      longTasks: tasks.length,
      longestTaskMs: round(Math.max(0, ...tasks)),
      recalcStyleMs: round(
        (to.recalcStyleSeconds - from.recalcStyleSeconds) * 1000,
      ),
      recalcStyles: (await counts()) - recalcsFrom,
      layoutMs: round((to.layoutSeconds - from.layoutSeconds) * 1000),
    }
  } finally {
    await page.close()
  }
}
