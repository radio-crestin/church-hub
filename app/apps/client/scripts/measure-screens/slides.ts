import type { Page } from '@playwright/test'

import type { Api } from './api'

/** A song with several slides, moved to its next slide as an operator does. */
export async function slideMover(api: Api, songId: number) {
  const { slides } = await api.get<{ slides: { content: string }[] }>(
    `/api/songs/${songId}`,
  )
  let index = 0
  return {
    /** Shows the next slide; how long the server took to answer, ms. */
    async next(): Promise<number> {
      index = (index + 1) % slides.length
      const from = performance.now()
      await api.post('/api/presentation/temporary-song', {
        songId,
        slideIndex: index,
      })
      return performance.now() - from
    },
    slides: slides.length,
  }
}

/** Notes when each new slide is drawn on a display's window. */
export function watchSlides(page: Page) {
  return page.evaluate(() => {
    const drawn: number[] = []
    ;(window as unknown as { __drawn: number[] }).__drawn = drawn
    let text = document.body.innerText
    new MutationObserver(() => {
      if (document.body.innerText === text) return
      text = document.body.innerText
      requestAnimationFrame(() =>
        drawn.push(performance.timeOrigin + performance.now()),
      )
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    })
  })
}

/** The first drawing after `sentAt` (epoch ms), ms after it; null when none came. */
export async function drawnAfter(page: Page, sentAt: number) {
  const at = await page.evaluate(
    (sentAt) =>
      (window as unknown as { __drawn: number[] }).__drawn.find(
        (drawn) => drawn >= sentAt,
      ) ?? null,
    sentAt,
  )
  return at === null ? null : Math.round(at - sentAt)
}

/** The first song of `songIds` with at least `count` slides. */
export async function songWithSlides(api: Api, count: number) {
  const { songs } = await api.get<{ songs: { id: number }[] }>(
    '/api/songs?limit=80',
  )
  for (const { id } of songs) {
    const song = await api.get<{ slides: unknown[] }>(`/api/songs/${id}`)
    if (song.slides.length >= count) return id
  }
  throw new Error(`no song with ${count} slides`)
}
