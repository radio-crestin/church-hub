import { type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

const OUT = process.env.DEMO_OUT ?? ''
test.use({
  viewport: { width: 1920, height: 1080 },
  video: { mode: 'on', size: { width: 1920, height: 1080 } },
})

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
  )
}

async function save(page: Page, id: string) {
  await page.waitForTimeout(800)
  const video = page.video()
  await page.close()
  await video?.saveAs(`${OUT}/${id}.webm`)
}

for (const theme of ['light', 'dark'] as const) {
  test(`record categories ${theme}`, async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await setTheme(page, theme)
    const created = await request.post('/api/categories', {
      data: { name: `Old hymns ${theme}` },
    })
    const id = (await created.json()).data.id as number
    try {
      await page.goto('/settings/songs/your-songs')
      await page.waitForTimeout(1200)
      const trash = page.getByTestId(`category-card-${id}`).getByTitle('Delete', { exact: true })
      await trash.scrollIntoViewIfNeeded()
      await trash.hover()
      await page.waitForTimeout(1500)
      await trash.click()
      await page.waitForTimeout(2500)
      await page.keyboard.press('Escape')
      await save(page, `after-categories${theme === 'dark' ? '-dark' : ''}`)
    } finally {
      await request.delete(`/api/categories/${id}`)
    }
  })
}

test('record clear logs', async ({ page }) => {
  await setAppLanguage(page, 'en')
  await setTheme(page, 'light')
  await page.goto('/settings/logs')
  await page.waitForTimeout(1200)
  const clear = page.getByRole('button', { name: 'Clear logs' }).first()
  await clear.scrollIntoViewIfNeeded()
  await page.waitForTimeout(1000)
  await clear.click()
  await page.waitForTimeout(2500)
  await page.keyboard.press('Escape')
  await page.mouse.click(10, 10)
  await save(page, 'after-reset')
})

for (const theme of ['light', 'dark'] as const) {
  test(`record field error ${theme}`, async ({ page }) => {
    await setAppLanguage(page, 'en')
    await setTheme(page, theme)
    await page.goto('/settings/sidebar')
    await page.waitForTimeout(1200)
    await page.getByRole('button', { name: 'Add custom page' }).click()
    await page.waitForTimeout(1000)
    await page.locator('dialog[open]').getByRole('button', { name: 'Add page' }).click()
    await page.waitForTimeout(2500)
    await save(page, `after-errors${theme === 'dark' ? '-dark' : ''}`)
  })
}
