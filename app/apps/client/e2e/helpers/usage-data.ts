import { type BrowserContext, expect, type Page } from '@playwright/test'

import { USAGE_DATA_ANSWER_KEY } from '../../src/features/analytics/services/usageDataAnswerKey'

/** Long enough for anything PostHog had queued, or would start, to go. */
export const SETTLE_MS = 4000

/** The installation's switch, for every device. */
export async function setUsageData(page: Page, enabled: boolean) {
  const response = await page.request.put('/api/analytics', {
    data: { enabled },
  })
  expect(response.ok()).toBeTruthy()
}

type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>

/**
 * `state` for a browser that already answered no on `origin`, as auth.setup.ts
 * makes the suite's own: a new context on an extra server is otherwise asked,
 * and the question covers the bottom-right corner (a page's Save).
 */
export function answeredNo(state: StorageState, origin: string): StorageState {
  return {
    ...state,
    origins: [
      ...state.origins,
      {
        origin,
        localStorage: [{ name: USAGE_DATA_ANSWER_KEY, value: 'declined' }],
      },
    ],
  }
}

/** This browser as one that was never asked (auth.setup.ts answered no for it). */
export async function forgetAnswer(page: Page) {
  await page.goto('/settings/about')
  await page.evaluate(
    (key) => localStorage.removeItem(key),
    USAGE_DATA_ANSWER_KEY,
  )
  await page.reload()
}

export const prompt = (page: Page) => page.getByTestId('usage-data-prompt')

export async function answer(page: Page, yes: boolean) {
  await prompt(page)
    .getByRole('button', { name: yes ? /^(yes|da)$/i : /^(no|nu)$/i })
    .click()
  await expect(prompt(page)).toBeHidden()
}

export const deviceId = (page: Page) =>
  page.evaluate(() => localStorage.getItem('church-hub:analytics-device-id'))
