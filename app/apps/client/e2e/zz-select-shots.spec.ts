import { expect, type Page, test } from '@playwright/test'

import { openSelect, selectOption } from './helpers/select-option'

const OUT = '/private/tmp/claude-501/s/844157556033/scratchpad/select-shots'

async function setTheme(page: Page, theme: 'light' | 'dark' | 'system') {
  await page.goto('/settings/appearance')
  const trigger = page.getByTestId('appearance-theme')
  await expect(trigger).toBeEnabled({ timeout: 15000 })
  await selectOption(trigger, theme)
  // Lets the colours finish their transition before a screenshot.
  await page.waitForTimeout(600)
}

test('select screenshots', async ({ page, request }) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1440, height: 900 })
  const tag = `${Date.now()}`
  const ids: number[] = []
  for (const name of [
    `Sfânt ${tag}`,
    `Țară ${tag}`,
    'Laudă și închinare',
    'Colinde',
    'Cântări de nuntă',
  ]) {
    const r = await request.post('/api/categories', { data: { name } })
    ids.push((await r.json()).data.id)
  }
  try {
    for (const theme of ['dark', 'light'] as const) {
      await setTheme(page, theme)
      await openSelect(page.getByTestId('appearance-theme'))
      await page.screenshot({ path: `${OUT}/appearance-${theme}.png` })
      await page.keyboard.press('Escape')

      await page.goto('/settings/songs/your-songs')
      await page
        .getByRole('button', { name: /^(Export songs|Exportă cântările)$/ })
        .click()
      const dialog = page.locator('dialog[open]')
      await dialog.getByText(/^(By category|După categorie)$/).click()
      await openSelect(dialog.getByTestId('category-picker'))
      await page.keyboard.type('ca')
      await page.keyboard.press('ArrowDown')
      await page.screenshot({ path: `${OUT}/dialog-search-${theme}.png` })
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')

      await page.goto('/mixing?tab=setup')
      await expect(page.locator('#mixing-kind')).toBeVisible({ timeout: 15000 })
      await page.locator('#mixing-kind').focus()
      await page.keyboard.press('ArrowDown')
      await page.screenshot({ path: `${OUT}/mixing-${theme}.png` })
      await page.keyboard.press('Escape')
      await page.locator('#mixing-kind').focus()
      await page.screenshot({ path: `${OUT}/mixing-focus-${theme}.png` })
    }

    await page.setViewportSize({ width: 390, height: 844 })
    for (const theme of ['dark', 'light'] as const) {
      await setTheme(page, theme)
      await openSelect(page.getByTestId('appearance-theme'))
      await page.screenshot({ path: `${OUT}/phone-sheet-${theme}.png` })
      await page.mouse.click(195, 60)
      await page.goto('/settings/songs/share-songs')
      await openSelect(page.locator('#song-file-export-category'))
      await page.screenshot({ path: `${OUT}/phone-sheet-search-${theme}.png` })
      await page.mouse.click(195, 30)
    }
  } finally {
    await page.setViewportSize({ width: 1440, height: 900 })
    await setTheme(page, 'system')
    for (const id of ids) await request.delete(`/api/categories/${id}`)
  }
})
