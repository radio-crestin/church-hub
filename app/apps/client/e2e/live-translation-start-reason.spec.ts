import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Live Translation says why Start can't be used, right under it: with no API
 * key it names the key and opens its field; a start the provider refuses is
 * explained in the operator's language, not in the provider's raw text.
 */

const SETTINGS = '/api/live-translation/settings'

let before: Record<string, unknown>

async function saveOpenAIKey(request: APIRequestContext, key: string) {
  const res = await request.put(SETTINGS, {
    data: { ...before, engine: 'openai', openaiApiKey: key },
  })
  expect(res.ok()).toBe(true)
}

test.beforeEach(async ({ request }) => {
  before = await (await request.get(SETTINGS)).json()
})

test.afterEach(async ({ request }) => {
  await request.put(SETTINGS, { data: before })
})

test('with no API key, Start says to configure it and opens the key field', async ({
  page,
  request,
}) => {
  await saveOpenAIKey(request, '')
  await setAppLanguage(page, 'en')
  await page.goto('/live-translation/')

  const start = page.getByTestId('live-translation-start')
  const reason =
    'The OpenAI API key is missing. Add it in Settings to start the translation.'
  await expect(start).toBeDisabled()
  await expect(page.getByTestId('live-translation-problem')).toContainText(
    reason,
  )
  await expect(start).toHaveAccessibleDescription(reason)

  await page.getByRole('button', { name: 'Edit key' }).click()
  await expect(page.getByLabel('OpenAI API key')).toBeFocused()
})

test('with a key saved, Start is ready and nothing is explained', async ({
  page,
  request,
}) => {
  await saveOpenAIKey(request, 'sk-e2e-start-reason')
  await setAppLanguage(page, 'en')
  await page.goto('/live-translation/')

  await expect(page.getByTestId('live-translation-start')).toBeEnabled()
  await expect(page.getByTestId('live-translation-problem')).toBeHidden()
})

test('a key the provider refuses is explained in Romanian, not in its raw text', async ({
  page,
  request,
}) => {
  await saveOpenAIKey(request, 'sk-e2e-start-reason')
  await setAppLanguage(page, 'ro')
  const raw =
    'invalid_api_key: Incorrect API key provided: sk-e2e-st***. You can find your API key at https://platform.openai.com/account/api-keys.'
  await page.route('**/api/live-translation/start', (route) =>
    route.fulfill({
      status: 500,
      json: { error: raw, code: 'api_key_invalid' },
    }),
  )
  await page.goto('/live-translation/')

  await page.getByTestId('live-translation-start').click()
  const problem = page.getByTestId('live-translation-problem')
  await expect(problem).toContainText(
    'Cheia API OpenAI nu este validă. Verific-o în Setări.',
  )
  await expect(problem).not.toContainText('Incorrect API key')

  await problem.getByRole('button', { name: 'Editează cheia' }).click()
  await expect(page.getByLabel('Cheie API OpenAI')).toBeFocused()
})

test('the server names a missing key with a code', async ({ request }) => {
  await saveOpenAIKey(request, '')
  const res = await request.post('/api/live-translation/start', {
    data: { engine: 'openai' },
  })
  expect(res.status()).toBe(400)
  expect(await res.json()).toMatchObject({ code: 'api_key_missing' })
})
