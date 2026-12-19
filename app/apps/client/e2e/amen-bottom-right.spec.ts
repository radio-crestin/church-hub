import { DatabaseSync } from 'node:sqlite'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * "Amin" sits bottom-right on every screen (T-314): the stage design, and so
 * the Chords screen, used to put it top-left. On the stage it stands just
 * above the next-slide strip, and the last slide's lyrics end above it. On
 * upgrade, a template whose "Amin" is still up top moves it there once.
 */

interface Edge {
  enabled: boolean
  value: number
  unit: string
}

interface Placed {
  constraints: { top: Edge; right: Edge; bottom: Edge; left: Edge }
  size: { width: number; height: number }
  style: { alignment: string; verticalAlignment: string }
}

interface Screen {
  id: number
  name: string
  templateId: number
  contentConfigs: { song_last_slide: { amen: Placed; mainText: Placed } }
}

async function screenNamed(api: APIRequestContext, name: string) {
  const list = (await (await api.get('/api/screens')).json()).data as Screen[]
  const found = list.find((screen) => screen.name === name)
  expect(found, name).toBeTruthy()
  return (await (await api.get(`/api/screens/${found!.id}`)).json())
    .data as Screen
}

/** Where "Amin" is drawn: its glyphs' box, in % of the screen. */
async function amenOnScreen(page: Page) {
  // The fitter keeps an aria-hidden copy for measuring: the drawn one has data-line.
  const amen = page.locator('[data-line]').filter({ hasText: /^Amin!$/ })
  await expect(amen).toBeVisible({ timeout: 15000 })
  return amen.evaluate((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    const rect = range.getBoundingClientRect()
    return {
      right: (rect.right / window.innerWidth) * 100,
      top: (rect.top / window.innerHeight) * 100,
      bottom: (rect.bottom / window.innerHeight) * 100,
    }
  })
}

test.describe('"Amin" at the bottom right', () => {
  let songId = 0

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/stop')
    if (songId) await request.delete(`/api/songs/${songId}`)
  })

  test('on the Chords screen, above the next-slide strip', async ({
    page,
    request,
  }) => {
    const response = await request.post('/api/songs', {
      data: {
        title: `E2E Amin ${Date.now()}`,
        slides: [
          { content: '<p>Cât de mare ești Tu</p>', sortOrder: 0 },
          { content: '<p>Sfânt și minunat în toate</p>', sortOrder: 1 },
        ],
      },
    })
    expect(response.status()).toBe(201)
    songId = (await response.json()).data.id
    const chords = await screenNamed(request, 'Chords')

    await page.setViewportSize({ width: 1600, height: 900 })
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 1 },
    })
    await page.goto(`/screen/${chords.id}`)
    const amen = await amenOnScreen(page)
    expect(amen.right, 'on the right edge').toBeGreaterThan(90)
    expect(amen.top, 'in the bottom part').toBeGreaterThan(60)
    // The strip starts at 78% of the screen.
    expect(amen.bottom, 'above the next-slide strip').toBeLessThanOrEqual(78)

    // The last slide's lyrics end above it.
    const lyrics = page
      .getByTestId('chorded-text')
      .or(page.getByText('Sfânt și minunat în toate'))
    const lyricsBottom = await lyrics
      .first()
      .evaluate(
        (element) =>
          (element.getBoundingClientRect().bottom / window.innerHeight) * 100,
      )
    expect(lyricsBottom).toBeLessThanOrEqual(amen.top + 1)
  })
})

test.describe('the upgrade', () => {
  test.describe.configure({ timeout: 300_000 })

  let server: ExtraServer
  let api: APIRequestContext

  test.beforeAll(async () => {
    server = new ExtraServer()
    await server.start()
    api = await server.adminRequest()
  })

  test.afterAll(async () => {
    await api?.dispose()
    await server?.dispose()
  })

  test('moves a top-left "Amin" to the bottom right once', async () => {
    const stage = await screenNamed(api, 'Stage')
    const main = await screenNamed(api, 'Main')
    const mainAmen = main.contentConfigs.song_last_slide.amen

    // The stage template as the version before had it: "Amin" top-left, the
    // last slide's lyrics down to the strip.
    await api.dispose()
    await server.stop()
    const db = new DatabaseSync(server.databasePath)
    try {
      const row = db
        .prepare('SELECT layouts FROM slide_templates WHERE id = ?')
        .get(stage.templateId) as { layouts: string }
      const layouts = JSON.parse(row.layouts)
      const last = layouts.song_last_slide
      const edge = (value: number) => ({ enabled: true, value, unit: '%' })
      last.amen.constraints = {
        top: edge(3),
        right: edge(40),
        bottom: edge(89),
        left: edge(4),
      }
      last.amen.size = { ...last.amen.size, width: 56, height: 8 }
      last.amen.style.alignment = 'left'
      last.mainText.constraints.bottom = edge(24)
      last.mainText.size = { ...last.mainText.size, height: 63 }
      db.prepare('UPDATE slide_templates SET layouts = ? WHERE id = ?').run(
        JSON.stringify(layouts),
        stage.templateId,
      )
      db.prepare(
        "DELETE FROM app_settings WHERE key = 'move_amen_bottom_right_v1'",
      ).run()
    } finally {
      db.close()
    }
    await server.start()
    api = await server.adminRequest()

    expect(server.log).toContain('"Amin" moved bottom-right on 1 template(s)')
    const after = (await screenNamed(api, 'Stage')).contentConfigs
      .song_last_slide
    expect(after.amen.constraints.top.value).toBe(68)
    expect(after.amen.constraints.right.value).toBe(4)
    expect(after.amen.constraints.bottom.value).toBe(23)
    expect(after.amen.style).toMatchObject({
      alignment: 'right',
      verticalAlignment: 'bottom',
    })
    expect(after.mainText.constraints.bottom.value).toBe(33)
    expect(after.mainText.size.height).toBe(100 - 13 - 33)

    // An "Amin" already at the bottom stays where the church put it.
    expect(
      (await screenNamed(api, 'Main')).contentConfigs.song_last_slide.amen,
    ).toEqual(mainAmen)
  })
})
