import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * A settings page that isn't for this device (Connection, on a computer) sends
 * you to the first one that is, once: it used to redirect forever, one core
 * busy and the page never open.
 */
test('Connection on a computer opens the first settings page instead, once', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await setAppLanguage(page, 'en')
  await page.goto('/settings/connection')

  await expect(page).toHaveURL(/\/settings\/appearance/)
  await expect(
    page.getByTestId('settings-panel').getByTestId('page-title'),
  ).toHaveText('Appearance')
  expect(errors.filter((text) => /update depth|#185/.test(text))).toEqual([])
})
