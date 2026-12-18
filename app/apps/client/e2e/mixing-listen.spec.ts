import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The Listen button on every strip and mix (practice mixer): it solos that
 * strip alone on the console's phones and shows it pressed, moves to another
 * strip, and puts every solo back when pressed again; a phone's compact
 * strips leave it out. Another app's listen shows here too (the ping).
 */

test.describe.configure({ mode: 'serial' })

async function listening(request: APIRequestContext) {
  return (await (await request.get('/api/mixing/listen')).json()).data as {
    strip: string
  } | null
}

test.describe('Mixing: Listen on the strips', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await request.delete('/api/mixing/listen')
    await request.post('/api/mixing/disconnect')
  })

  test('a strip and a mix are heard alone on the phones, then every solo goes back', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=mixer')
    const leadVox = page.getByTestId('mixing-strip-ch/13-listen')
    const bus = page.getByTestId('mixing-strip-bus/01-listen')
    await expect(leadVox).toHaveAttribute('aria-pressed', 'false')
    await expect(leadVox).toHaveAccessibleName(
      /Listen to Lead Vox on the phones/,
    )

    await leadVox.click()
    await expect(leadVox).toHaveAttribute('aria-pressed', 'true')
    expect((await listening(request))?.strip).toBe('ch/13')
    const box = await leadVox.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(32)

    await bus.click()
    await expect(bus).toHaveAttribute('aria-pressed', 'true')
    await expect(leadVox).toHaveAttribute('aria-pressed', 'false')
    expect((await listening(request))?.strip).toBe('bus/01')

    await bus.click()
    await expect(bus).toHaveAttribute('aria-pressed', 'false')
    expect(await listening(request)).toBeNull()

    // A listen started elsewhere (an agent, another computer) shows here through the ping.
    await request.post('/api/mixing/listen', { data: { strip: 'ch/02' } })
    await expect(page.getByTestId('mixing-strip-ch/02-listen')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await request.delete('/api/mixing/listen')
    await expect(page.getByTestId('mixing-strip-ch/02-listen')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  test("a phone's compact strips leave Listen out", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing?view=mixer')
    await expect(page.getByTestId('mixing-strip-ch/01-mute')).toBeVisible()
    await expect(page.getByTestId('mixing-strip-ch/01-listen')).toHaveCount(0)
  })
})
