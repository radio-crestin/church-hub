import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { clearStage } from './helpers/clear-stage'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Settings › Console setup in Romanian (CH-291): the plan's notes and every
 * changed strip, section and field read in the person's language (PlanText
 * and the app's parameter names), while an agent still gets the notes in
 * English.
 */

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

test.describe('Mixing settings: the console setup review in Romanian', () => {
  let micId = ''

  test.beforeEach(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await clearStage(request)
    micId = (
      await tool<{ id: string }>(request, 'room_set_mic', {
        name: `Voce ${Date.now()}`,
        profileId: 'shure-sm58',
        input: { channel: 21 },
      })
    ).id
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/mixing/tools/room_remove_mic', {
      data: { micId },
    })
    await request.post('/api/mixing/disconnect')
  })

  test('the notes and the changes speak Romanian; the agent reads English', async ({
    page,
    request,
  }) => {
    const planned = await tool<{ warnings: string[] }>(
      request,
      'console_setup_plan',
      { processing: 'replace', reorder: true },
    )
    // An agent gets the same notes as English sentences.
    expect(planned.warnings.some((w) => w.startsWith('Re-patched: '))).toBe(
      true,
    )
    expect(
      planned.warnings.some((w) => w.startsWith('The starting points replace')),
    ).toBe(true)

    await setAppLanguage(page, 'ro')
    await page.goto('/mixing?view=settings&section=console-setup')
    const notes = page.getByTestId('mixing-console-setup-warnings')
    await expect(notes).toContainText('Intrări mutate:')
    await expect(notes).toContainText('Punctele de pornire înlocuiesc')
    await expect(notes).not.toContainText('Re-patched')
    await expect(notes).not.toContainText('{{')

    const strip = page
      .locator('[data-testid^="mixing-console-setup-strip-ch/"]')
      .first()
    await expect(strip.locator('summary')).toContainText(/Canal \d+/)
    await strip.locator('summary').click()
    await expect(strip).toContainText('Nume și culoare')
    await expect(strip).not.toContainText('Name & color')
  })
})
