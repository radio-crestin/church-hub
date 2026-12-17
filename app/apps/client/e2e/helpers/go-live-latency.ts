import type { Page } from '@playwright/test'

declare global {
  interface Window {
    /** When the slide with the awaited marker first showed (epoch ms). */
    __shownAt?: Promise<number>
  }
}

/**
 * How long going live takes, in ms: from the control window sending
 * `path` with `body` (what its go-live does) to the projector window laying
 * out the text `marker`. Both clocks are the machine's (performance
 * timeOrigin), so the two windows' times compare.
 */
export async function goLiveLatency(
  control: Page,
  projector: Page,
  path: string,
  body: object,
  marker: string,
): Promise<number> {
  await projector.evaluate((marker) => {
    const shown = () => {
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      )
      while (walker.nextNode()) {
        const text = walker.currentNode as Text
        if (
          text.data.includes(marker) &&
          (text.parentElement?.getClientRects().length ?? 0) > 0
        ) {
          return true
        }
      }
      return false
    }
    window.__shownAt = new Promise<number>((resolve) => {
      const observer = new MutationObserver(() => {
        if (!shown()) return
        observer.disconnect()
        resolve(performance.timeOrigin + performance.now())
      })
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      })
    })
  }, marker)
  const sentAt = await control.evaluate(
    async ({ path, body }) => {
      const at = performance.timeOrigin + performance.now()
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!response.ok) throw new Error(`${path} answered ${response.status}`)
      return at
    },
    { path, body },
  )
  const shownAt = await projector.evaluate(() =>
    Promise.race([
      window.__shownAt as Promise<number>,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('the slide never showed')), 15_000),
      ),
    ]),
  )
  return Math.round(shownAt - sentAt)
}
