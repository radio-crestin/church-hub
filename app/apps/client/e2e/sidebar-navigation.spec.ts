import { expect, test } from '@playwright/test'

/** The main sidebar takes the user to each of the app's main pages. */
test('the sidebar opens Songs, Bible, Programs and Settings', {
  tag: '@smoke',
}, async ({ page }) => {
  await page.goto('/')
  const sidebar = page.getByTestId('main-sidebar')
  for (const path of ['/songs', '/bible', '/schedules', '/settings']) {
    await sidebar.locator(`a[href="${path}"]`).first().click()
    await expect(page).toHaveURL(new RegExp(`${path}(/|$|\\?)`))
  }
})

test('the bell is a full finger tall on a phone', async ({
  browser,
  storageState,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    storageState,
  })
  const page = await context.newPage()
  await page.goto('/songs')
  await page.getByTestId('phone-menu-button').tap()
  await expect(page.getByTestId('main-sidebar')).toBeInViewport({ ratio: 1 })
  const bell = page.getByTestId('sidebar-notifications-bell')
  const box = await bell.boundingBox()
  if (!box) throw new Error('The bell has no box')

  // A tap 21px above or below the bell's middle is still the bell's.
  for (const dy of [-21, 0, 21]) {
    const tapped = await page.evaluate(
      ([x, y]) =>
        document
          .elementFromPoint(x, y)
          ?.closest('a')
          ?.getAttribute('data-testid'),
      [box.x + box.width / 2, box.y + box.height / 2 + dy],
    )
    expect(tapped).toBe('sidebar-notifications-bell')
  }
  await context.close()
})
