import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { PUBLIC_APP_URL } from '../playwright.config'

/**
 * The Control Room's "Live link": a link to any screen, not only the one the
 * preview mirrors, that anyone can watch with; and every link opens in a new
 * tab, to share from there.
 */

interface Share {
  id: string
  screenId: number
  url: string
}

async function linksOf(request: APIRequestContext, screenId: number) {
  const response = await request.get(`/api/shared-screens?screenId=${screenId}`)
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data as Share[]
}

test.describe('Control Room live link', () => {
  let stage: { id: number; name: string }

  test.beforeEach(async ({ request }) => {
    const response = await request.post('/api/screens', {
      data: {
        name: `E2E Live Link Stage ${Date.now()}`,
        type: 'stage',
        width: 1000,
        height: 1000,
      },
    })
    expect(response.ok()).toBeTruthy()
    stage = (await response.json()).data
  })

  test.afterEach(async ({ request }) => {
    for (const link of await linksOf(request, stage.id)) {
      await request.delete(`/api/shared-screens/${link.id}`)
    }
    await request.delete(`/api/screens/${stage.id}`)
  })

  test('shares the screen picked, and opens its link in a new tab', async ({
    page,
    context,
    request,
  }) => {
    // The viewer page itself is not under test here: answer it with a stub.
    await context.route(`${PUBLIC_APP_URL}/**`, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<p>viewer</p>' }),
    )
    await setAppLanguage(page, 'en')
    await page.goto('/present')
    await page.getByTestId('control-room-share-live').click()
    const modal = page.getByTestId('share-screen-modal')
    await expect(modal).toBeVisible()

    await modal
      .getByTestId('share-screen-choice')
      .selectOption(String(stage.id))
    await expect(modal.getByRole('heading', { level: 2 })).toContainText(
      stage.name,
    )
    await modal.getByTestId('share-screen-create').click()
    const url = await modal.getByTestId('share-screen-url').inputValue()

    const [link] = await linksOf(request, stage.id)
    expect(link?.url).toBe(url)

    const [tab] = await Promise.all([
      context.waitForEvent('page'),
      modal.getByTestId('share-screen-open').first().click(),
    ])
    await tab.waitForLoadState()
    expect(tab.url()).toBe(url)
    await tab.close()
  })
})
