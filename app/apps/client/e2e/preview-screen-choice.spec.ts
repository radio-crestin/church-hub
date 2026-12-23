import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * One screen is "shown in the previews" (T-186): the Control Room and the
 * Bible, song and program previews all mirror it, rendered with its own
 * config. Without a choice it is the main screen, and deleting the chosen
 * screen falls back to it. The test's Stage screen is square, so which screen
 * a preview mirrors shows in the preview's own proportions.
 */

interface ScreenSummary {
  id: number
  name: string
  type: string
  isPreviewScreen: boolean
  sortOrder: number
  width: number
  height: number
}

/** The routes whose page carries a live preview, and the ones checked here. */
const PREVIEW_PAGES = ['/present', '/bible']

async function listScreens(request: APIRequestContext) {
  const response = await request.get('/api/screens')
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data as ScreenSummary[]
}

async function setPreviewFlag(
  request: APIRequestContext,
  screen: ScreenSummary,
  isPreviewScreen: boolean,
) {
  const response = await request.post('/api/screens', {
    data: {
      id: screen.id,
      name: screen.name,
      type: screen.type,
      isPreviewScreen,
    },
  })
  expect(response.ok()).toBeTruthy()
}

/** The main projector screen: the first primary one, by sort order. */
function mainScreenOf(screens: ScreenSummary[]) {
  const main = [...screens]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .find((s) => s.type === 'primary')
  expect(main, 'a main (primary) screen exists').toBeTruthy()
  return main as ScreenSummary
}

/** Width over height of the live preview on the page. */
async function previewRatio(page: Page) {
  const preview = page.getByTestId('live-preview')
  await expect(preview).toBeVisible({ timeout: 15000 })
  const box = await preview.boundingBox()
  return box ? box.width / box.height : 0
}

/** Every page with a preview mirrors `screen`: its picker and proportions. */
async function expectEveryPreviewMirrors(page: Page, screen: ScreenSummary) {
  for (const path of PREVIEW_PAGES) {
    await page.goto(path)
    await expect(page.getByTestId('preview-screen-picker')).toHaveAttribute(
      'data-value',
      String(screen.id),
      { timeout: 15000 },
    )
    // The icon's tooltip says what it does and the screen shown now.
    await expect(page.getByTestId('preview-screen-picker')).toHaveAttribute(
      'title',
      new RegExp(`: ${screen.name}$`),
    )
    // The chords are the song's own choice.
    await expect(page.getByTestId('chord-version-picker')).toHaveCount(0)
    await expect
      .poll(() => previewRatio(page), { message: `preview on ${path}` })
      .toBeCloseTo(screen.width / screen.height, 1)
  }
}

test.describe('The previews mirror the screen chosen for them', () => {
  let chosenBefore: ScreenSummary | undefined
  let stage: ScreenSummary

  test.beforeEach(async ({ request }) => {
    const screens = await listScreens(request)
    chosenBefore = screens.find((s) => s.isPreviewScreen)
    // No choice made: the previews start on the main screen.
    if (chosenBefore) await setPreviewFlag(request, chosenBefore, false)

    const response = await request.post('/api/screens', {
      data: {
        name: `E2E Preview Stage ${Date.now()}`,
        type: 'stage',
        width: 1000,
        height: 1000,
      },
    })
    expect(response.ok()).toBeTruthy()
    stage = (await response.json()).data
  })

  test.afterEach(async ({ request }) => {
    await request.delete(`/api/screens/${stage.id}`)
    if (chosenBefore) await setPreviewFlag(request, chosenBefore, true)
  })

  test("the button's tooltip says it changes the preview's screen, in Romanian, and a program has no chords button", async ({
    page,
    request,
  }) => {
    const main = mainScreenOf(await listScreens(request))
    const response = await request.post('/api/schedules', {
      data: { title: `E2E Preview program ${Date.now()}` },
    })
    expect(response.ok()).toBeTruthy()
    const { id } = (await response.json()).data
    try {
      await setAppLanguage(page, 'ro')
      await page.goto(`/schedules/${id}`)
      const picker = page.getByTestId('preview-screen-picker')
      const name = `Schimbă ecranul din previzualizare: ${main.name}`
      await expect(picker).toHaveAccessibleName(name, { timeout: 15000 })
      await expect(picker).toHaveAttribute('title', name)
      await expect(page.getByTestId('chord-version-picker')).toHaveCount(0)
    } finally {
      await request.delete(`/api/schedules/${id}`)
    }
  })

  test('Stage chosen from the preview picker is mirrored by every preview, and its deletion falls back to the main screen', async ({
    page,
    request,
  }) => {
    await page.goto('/present')
    await page.getByTestId('preview-screen-picker').click()
    await page.getByTestId(`preview-screen-option-${stage.id}`).click()
    await expect
      .poll(
        async () =>
          (await listScreens(request)).find((s) => s.isPreviewScreen)?.id,
      )
      .toBe(stage.id)

    await expectEveryPreviewMirrors(page, stage)

    // Deleted elsewhere: the open preview hears it and falls back to main.
    expect((await request.delete(`/api/screens/${stage.id}`)).ok()).toBeTruthy()
    const main = mainScreenOf(await listScreens(request))
    await expect(page.getByTestId('preview-screen-picker')).toHaveAttribute(
      'data-value',
      String(main.id),
      { timeout: 15000 },
    )
    await expect
      .poll(() => previewRatio(page))
      .toBeCloseTo(main.width / main.height, 1)
  })
})
