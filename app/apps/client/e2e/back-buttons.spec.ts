import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Every way back names where it leads: an arrow and the parent page's name
 * ("Songs", "Presentations", "Themes", the presentation's title), read as
 * "Back to …". The Esc keycap shows only where Esc goes back, and Esc never
 * leaves the page while the operator types in a field.
 */

async function createPresentation(request: APIRequestContext, title: string) {
  const response = await request.post('/api/schedules', { data: { title } })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data.id as number
}

async function addSlides(request: APIRequestContext, scheduleId: number) {
  const response = await request.post(`/api/schedules/${scheduleId}/items`, {
    data: {
      slides: {
        slides: [
          {
            id: 'first',
            kind: 'title',
            elements: [
              {
                id: 'title',
                type: 'text',
                x: 160,
                y: 390,
                w: 1600,
                h: 300,
                html: '<p>Bun venit</p>',
                fontSize: 88,
              },
            ],
          },
        ],
      },
    },
  })
  expect(response.status(), await response.text()).toBe(201)
  return (await response.json()).data.id as number
}

async function createSong(request: APIRequestContext) {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Back ${Date.now()}`,
      slides: [{ content: 'Back button slide', type: 'verse' }],
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data.id as number
}

/** The back button: it says where it goes, and is the header's first control. */
async function expectBack(page: Page, testId: string, destination: string) {
  const back = page.getByTestId(testId)
  await expect(back).toBeVisible()
  await expect(back).toHaveText(new RegExp(`^${destination}`))
  await expect(back).toHaveAccessibleName(`Back to ${destination}`)
  await back.hover()
  await expect(page.getByRole('tooltip')).toHaveText(`Back to ${destination}`)
  return back
}

test.describe('Back buttons', () => {
  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
  })

  test('the slides editor goes back to its presentation, by name', async ({
    page,
    request,
  }) => {
    const title = `E2E Back deck ${Date.now()}`
    const scheduleId = await createPresentation(request, title)
    const itemId = await addSlides(request, scheduleId)
    await page.goto(`/schedules/${scheduleId}/slides/${itemId}`)

    const back = await expectBack(page, 'deck-editor-back', title)
    // Top-left of the editor's bar.
    const editor = await page.getByTestId('deck-editor').boundingBox()
    const box = await back.boundingBox()
    expect(box!.x - editor!.x).toBeLessThan(24)
    expect(box!.y - editor!.y).toBeLessThan(24)

    // The bar's icon-only buttons each say what they do.
    const bar = page.locator('header', { has: back })
    for (const name of [
      'Undo',
      'Redo',
      'Lock',
      'Duplicate',
      'Delete',
      'Bring forward',
      'Send backward',
    ]) {
      await expect(bar.getByRole('button', { name, exact: true })).toBeVisible()
    }
    await page.getByTestId('deck-editor-undo').hover()
    await expect(page.getByRole('tooltip')).toHaveText('Undo')

    await back.click()
    await expect(page).toHaveURL(new RegExp(`/schedules/${scheduleId}$`))
  })

  test('the presentation goes back to Presentations', async ({
    page,
    request,
  }) => {
    const scheduleId = await createPresentation(
      request,
      `E2E Back presentation ${Date.now()}`,
    )
    await page.goto(`/schedules/${scheduleId}`)
    const back = await expectBack(page, 'schedule-back', 'Presentations')
    await back.click()
    await expect(page).toHaveURL(/\/schedules\/?$/)
  })

  test('the theme editor has its way back top-left, to Themes', async ({
    page,
  }) => {
    await page.goto('/settings/themes')
    await page
      .getByTestId('template-card')
      .first()
      .getByRole('button', { name: 'Edit' })
      .click()
    const save = page.getByTestId('screen-editor-save')
    await expect(save).toBeVisible()

    const back = await expectBack(page, 'screen-editor-close', 'Themes')
    const box = await back.boundingBox()
    expect(box!.x).toBeLessThan(40)
    expect(box!.y).toBeLessThan(40)
    expect(box!.x).toBeLessThan((await save.boundingBox())!.x)

    await back.click()
    await expect(save).toBeHidden()
    await expect(page.getByTestId('templates-page')).toBeVisible()
  })

  test('the song page goes back to Songs, with Esc too but not while typing', async ({
    page,
    request,
  }) => {
    const songId = await createSong(request)
    try {
      await page.goto(`/songs/${songId}`)
      const back = await expectBack(page, 'song-back', 'Songs')
      await expect(back.locator('kbd')).toHaveText('Esc')

      // Esc in a text field stays with the field.
      await page.evaluate(() => {
        const input = document.createElement('input')
        input.setAttribute('data-testid', 'typing-field')
        document.querySelector('main')?.prepend(input)
      })
      const typing = page.getByTestId('typing-field')
      await typing.focus()
      await typing.press('Escape')
      await page.waitForTimeout(500)
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))

      // Elsewhere Esc goes back, like the button.
      await typing.blur()
      await page.keyboard.press('Escape')
      await expect(page).toHaveURL(/\/songs\/?(\?.*)?$/)
    } finally {
      await request.delete(`/api/songs/${songId}`).catch(() => {})
    }
  })

  test('the song editor goes back to its song', async ({ page, request }) => {
    const songId = await createSong(request)
    try {
      await page.goto(`/songs/${songId}?edit=slides`)
      const back = await expectBack(page, 'song-editor-done', 'Song')
      await back.click()
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}(\\?.*)?$`))
      await expect(page.getByTestId('song-back')).toBeVisible()
    } finally {
      await request.delete(`/api/songs/${songId}`).catch(() => {})
    }
  })
})
