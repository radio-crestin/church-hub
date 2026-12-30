import type { Page } from '@playwright/test'

/**
 * The page's timers of `ms` to a second wait from now on, and `release` runs those due at once: how a busy computer
 * catches up after it stalled. Longer ones (a request's time limit) aren't due yet.
 */
export async function holdTimers(page: Page) {
  await page.addInitScript(() => {
    const realSet = window.setTimeout.bind(window)
    const realClear = window.clearTimeout.bind(window)
    const held = new Map<unknown, () => void>()
    const timers = { from: Number.POSITIVE_INFINITY, held }
    Object.assign(window, { heldTimers: timers })
    window.setTimeout = ((run: () => void, ms = 0, ...rest: unknown[]) => {
      if (ms < timers.from || ms > 1000) return realSet(run, ms, ...rest)
      const id = realSet(() => {}, 0)
      held.set(id, run)
      return id
    }) as typeof window.setTimeout
    window.clearTimeout = ((id?: number) => {
      held.delete(id)
      realClear(id)
    }) as typeof window.clearTimeout
  })
  type Held = { heldTimers: { from: number; held: Map<unknown, () => void> } }
  const hold = (ms: number) =>
    page.evaluate((from) => {
      ;(window as unknown as Held).heldTimers.from = from
    }, ms)
  const count = () =>
    page.evaluate(() => (window as unknown as Held).heldTimers.held.size)
  const release = () =>
    page.evaluate(() => {
      const timers = (window as unknown as Held).heldTimers
      timers.from = Number.POSITIVE_INFINITY
      const due = [...timers.held.values()]
      timers.held.clear()
      for (const run of due) run()
    })
  return { hold, count, release }
}
