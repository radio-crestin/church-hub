import type { Page } from '@playwright/test'

import { pageApi } from './web-app'

/**
 * What a web-app page's own server shows on the church's screens: the
 * presented song's title and slide (the live specs, T-3044).
 */
export interface LiveView {
  title: string | null
  slide: number | null
}

/** What a page's server shows now. */
export async function liveView(page: Page): Promise<LiveView> {
  const state = (await pageApi(page, 'GET', '/api/presentation/state')).json
    ?.data as {
    temporaryContent: {
      data: { title?: string; currentSlideIndex?: number }
    } | null
  } | null
  const content = state?.temporaryContent?.data
  return {
    title: content?.title ?? null,
    slide: content?.currentSlideIndex ?? null,
  }
}

/**
 * Waits on `page` (polling its own server from inside it, as fast as it
 * answers) until it shows `view`; resolves with the moment it did.
 */
export function seenAt(page: Page, view: LiveView): Promise<number> {
  return page.evaluate(async ({ title, slide }) => {
    const deadline = Date.now() + 15_000
    while (Date.now() < deadline) {
      const response = await fetch(
        'http://church-pc.invalid/api/presentation/state',
      ).catch(() => null)
      const data = response?.ok ? (await response.json()).data : null
      const content = data?.temporaryContent?.data
      if (content?.title === title && content?.currentSlideIndex === slide) {
        return Date.now()
      }
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    throw new Error(`never showed ${title} #${slide}`)
  }, view)
}

/**
 * The slides `page` shows over `ms` (polling its own server from inside
 * it), each change once, in order.
 */
export function slidesShown(page: Page, ms: number): Promise<number[]> {
  return page.evaluate(async (ms) => {
    const shown: number[] = []
    const until = Date.now() + ms
    while (Date.now() < until) {
      const response = await fetch(
        'http://church-pc.invalid/api/presentation/state',
      ).catch(() => null)
      const data = response?.ok ? (await response.json()).data : null
      const slide = data?.temporaryContent?.data?.currentSlideIndex
      if (typeof slide === 'number' && shown.at(-1) !== slide) shown.push(slide)
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    return shown
  }, ms)
}
