import { DatabaseSync } from 'node:sqlite'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { TEST_DB_PATH } from '../playwright.config'

/**
 * A song's first slide (with a gama) and last slide (with "Amin") have their
 * own layouts. A screen made before those layouts existed never saved them,
 * and the factory design used in their place made the last slide of a song
 * jump to another font, size and position while stepping through a program
 * (T-110). Such a screen's first/last slide layouts follow its own song design.
 */

const CUSTOM_FONT = 'Times New Roman'

/** A primary screen as an older version left it: no first/last slide layouts. */
async function createScreenWithoutSongSlideLayouts(
  request: APIRequestContext,
): Promise<number> {
  const created = await request.post('/api/screens', {
    data: { name: `E2E Old Screen ${Date.now()}`, type: 'primary' },
  })
  expect(created.ok()).toBeTruthy()
  const screenId: number = (await created.json()).data.id

  const db = new DatabaseSync(TEST_DB_PATH)
  try {
    // The screen's own template, without the two layouts.
    db.prepare(
      `UPDATE slide_templates
       SET layouts = json_remove(layouts, '$.song_first_slide', '$.song_last_slide')
       WHERE id = (SELECT template_id FROM screens WHERE id = ?)`,
    ).run(screenId)
  } finally {
    db.close()
  }

  const screen = (await (await request.get(`/api/screens/${screenId}`)).json())
    .data
  const song = screen.contentConfigs.song
  const saved = await request.put(`/api/screens/${screenId}/config/song`, {
    data: {
      config: {
        ...song,
        mainText: {
          ...song.mainText,
          style: { ...song.mainText.style, fontFamily: CUSTOM_FONT },
        },
      },
    },
  })
  expect(saved.ok()).toBeTruthy()
  return screenId
}

/** The lyrics as the screen draws them (not its hidden measuring copy). */
function drawnLyrics(screen: Page, lyrics: string) {
  return screen.locator('[data-style-anchor]', { hasText: lyrics })
}

/** The font the screen draws a slide's lyrics in, once that slide is up. */
async function lyricsFont(screen: Page, lyrics: string): Promise<string> {
  const text = drawnLyrics(screen, lyrics)
  await expect(text).toBeVisible({ timeout: 10000 })
  return text.evaluate((el) => getComputedStyle(el).fontFamily)
}

test('the last slide of a song keeps the screen song design', async ({
  page,
  request,
}) => {
  const title = `E2E Last Slide Design ${Date.now()}`
  const song = (
    await (
      await request.post('/api/songs', {
        data: {
          title,
          slides: [0, 1].map((i) => ({
            content: `${title} slide ${i + 1}`,
            sortOrder: i,
          })),
        },
      })
    ).json()
  ).data
  const screenId = await createScreenWithoutSongSlideLayouts(request)

  try {
    await page.setViewportSize({ width: 960, height: 540 })
    await page.goto(`/screen/${screenId}`)
    await request.post('/api/presentation/temporary-song', {
      data: { songId: song.id, slideIndex: 0 },
    })
    expect(await lyricsFont(page, `${title} slide 1`)).toContain(CUSTOM_FONT)

    // Stepping on, the last slide is its own slide, drawn in the same design.
    await request.post('/api/presentation/navigate-temporary', {
      data: { direction: 'next', requestTimestamp: Date.now() },
    })
    expect(await lyricsFont(page, `${title} slide 2`)).toContain(CUSTOM_FONT)
    await expect(drawnLyrics(page, `${title} slide 1`)).toHaveCount(0)
    await expect(page.getByText('Amin!').filter({ visible: true })).toHaveCount(
      1,
    )
  } finally {
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/screens/${screenId}`)
    await request.delete(`/api/songs/${song.id}`)
  }
})
