import type { Page } from '@playwright/test'

/** The page's animation frames, or the work React puts off to a task of its own. */
type Due = 'frames' | 'work'
type Held = {
  heldDue: Record<Due, { isHeld: boolean; runs: (() => void)[] }>
}

/**
 * Holds what the page is due to do, and lets it go in an order of the test's:
 * on a busy computer a frame can come before React has drawn what it was told.
 */
export async function holdFrames(page: Page) {
  await page.addInitScript(() => {
    const realFrame = window.requestAnimationFrame.bind(window)
    const realPost = MessagePort.prototype.postMessage
    const frames = { isHeld: false, runs: [] as (() => void)[] }
    const work = { isHeld: false, runs: [] as (() => void)[] }
    Object.assign(window, { heldDue: { frames, work } })
    window.requestAnimationFrame = (run) =>
      realFrame((now) => {
        if (frames.isHeld) frames.runs.push(() => run(now))
        else run(now)
      })
    // React's scheduler gives itself the next task by a message.
    MessagePort.prototype.postMessage = function (...sent: unknown[]) {
      const post = () => Reflect.apply(realPost, this, sent)
      if (work.isHeld) work.runs.push(post)
      else post()
    }
  })
  const hold = (due: Due) =>
    page.evaluate((what) => {
      ;(window as unknown as Held).heldDue[what].isHeld = true
    }, due)
  const count = (due: Due) =>
    page.evaluate(
      (what) => (window as unknown as Held).heldDue[what].runs.length,
      due,
    )
  /** Runs what is held; what comes of it is held again. */
  const run = (due: Due) =>
    page.evaluate((what) => {
      const { runs } = (window as unknown as Held).heldDue[what]
      for (const go of runs.splice(0)) go()
    }, due)
  /** The frames held first, then the work, and all goes on by itself. */
  const release = () =>
    page.evaluate(() => {
      const { frames, work } = (window as unknown as Held).heldDue
      for (const due of [frames, work]) {
        due.isHeld = false
        for (const go of due.runs.splice(0)) go()
      }
    })
  return { hold, count, run, release }
}
