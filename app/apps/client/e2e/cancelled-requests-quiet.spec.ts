import { expect, test } from '@playwright/test'

/**
 * Leaving a page while its list still loads cancels the request. That is no
 * failure, so the console stays free of "[app:fetcher] … failed" errors.
 */
test('leaving a page mid-load logs no failed request', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  let answered = () => {}
  const songsRequested = new Promise<void>((resolve) => {
    answered = resolve
  })
  await page.route('**/api/songs?*', async (route) => {
    answered()
    await new Promise((resolve) => setTimeout(resolve, 2_000))
    await route.continue().catch(() => {})
  })

  await page.goto('/songs')
  await songsRequested
  await page.getByTestId('sidebar-link-bible').click()
  await expect(page).toHaveURL(/\/bible/)
  await page.waitForTimeout(2_500)

  expect(errors.filter((text) => text.includes('[app:fetcher]'))).toEqual([])
})
