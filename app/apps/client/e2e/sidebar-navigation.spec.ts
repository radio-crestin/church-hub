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

test('the bell and the Settings gear stand side by side, each a full finger tall on a phone', async ({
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
  const gear = page.getByTestId('sidebar-link-settings')

  const [left, right] = [await bell.boundingBox(), await gear.boundingBox()]
  if (!left || !right) throw new Error('An icon has no box')
  expect(right.x - (left.x + left.width)).toBeGreaterThanOrEqual(0)
  expect(right.x - (left.x + left.width)).toBeLessThan(3)

  // A tap 21px above or below an icon's middle is still that icon's.
  const tapped = (box: typeof left, dy: number) =>
    page.evaluate(
      ([x, y]) =>
        document
          .elementFromPoint(x, y)
          ?.closest('a')
          ?.getAttribute('data-testid'),
      [box.x + box.width / 2, box.y + box.height / 2 + dy],
    )
  for (const dy of [-21, 0, 21]) {
    expect(await tapped(left, dy)).toBe('sidebar-notifications-bell')
    expect(await tapped(right, dy)).toBe('sidebar-link-settings')
  }
  await context.close()
})
