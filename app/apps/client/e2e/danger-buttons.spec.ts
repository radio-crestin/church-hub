import { expect, type Locator, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { contrastRatio } from './helpers/contrast'

/**
 * Destructive actions are drawn in the `danger` token in both themes: the
 * button confirming one is a solid `danger-fill` with white text, and a
 * trash icon turns `danger` on hover. Neither is the projector's red.
 */

type Theme = 'light' | 'dark'

/** Shows the app in `theme`, whatever the test database has saved. */
async function setTheme(page: Page, theme: Theme) {
  await page.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
  )
}

/** The token's value in this page's theme, as the browser resolves it. */
async function tokenColour(page: Page, token: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('span')
    probe.style.color = `var(--ch-${name})`
    document.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  }, token)
}

async function style(locator: Locator, property: 'color' | 'backgroundColor') {
  return locator.evaluate((el, p) => getComputedStyle(el)[p], property)
}

for (const theme of ['light', 'dark'] as const) {
  test(`destructive buttons use the danger token in the ${theme} theme`, async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await setTheme(page, theme)
    const name = `Danger ${theme} ${Date.now()}`
    const created = await request.post('/api/categories', { data: { name } })
    expect(created.ok()).toBe(true)
    const categoryId = (await created.json()).data.id as number

    try {
      await page.goto('/settings/songs/your-songs')
      await expect(page.locator('html')).toHaveClass(new RegExp(theme))
      const danger = await tokenColour(page, 'danger')
      const dangerFill = await tokenColour(page, 'danger-fill')
      // The row under the pointer is `bg-hover`.
      const hover = await tokenColour(page, 'hover')
      expect(danger).not.toBe(await tokenColour(page, 'live'))

      await test.step('a trash icon turns danger on hover', async () => {
        const row = page.getByTestId(`category-card-${categoryId}`)
        const trash = row.getByTitle('Delete', { exact: true })
        await trash.hover()
        await expect.poll(() => style(trash, 'color')).toBe(danger)
        expect(contrastRatio(danger, hover)).toBeGreaterThanOrEqual(3)
      })

      await test.step('the confirm button is danger-fill with white text', async () => {
        await page
          .getByTestId(`category-card-${categoryId}`)
          .getByTitle('Delete', { exact: true })
          .click()
        const confirm = page
          .getByRole('dialog')
          .getByRole('button', { name: 'Delete', exact: true })
        await expect(confirm).toBeVisible()
        expect(await style(confirm, 'backgroundColor')).toBe(dangerFill)
        const text = await style(confirm, 'color')
        expect(contrastRatio(text, dangerFill)).toBeGreaterThanOrEqual(4.5)
        await page.keyboard.press('Escape')
      })
    } finally {
      await request.delete(`/api/categories/${categoryId}`)
    }
  })
}
