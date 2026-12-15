import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { openSelect, selectOption } from './helpers/select-option'

/**
 * The app's one Select (`~/ui/select`): a trigger that looks like the text
 * inputs, a list it opens under itself (a bottom sheet on a phone), a search
 * box on long lists that ignores case and diacritics, the ARIA combobox
 * keys, and an Escape that closes only the list.
 */

const activeValue = async (page: Page, focused: string) => {
  const activeId = await page
    .locator(focused)
    .getAttribute('aria-activedescendant')
  return page.locator(`[id="${activeId}"]`).getAttribute('data-value')
}

async function createCategories(api: APIRequestContext, names: string[]) {
  const ids: number[] = []
  for (const name of names) {
    const response = await api.post('/api/categories', { data: { name } })
    expect(response.ok()).toBe(true)
    ids.push((await response.json()).data.id)
  }
  return ids
}

async function deleteCategories(api: APIRequestContext, ids: number[]) {
  for (const id of ids) await api.delete(`/api/categories/${id}`)
}

test.describe('Select', () => {
  test('picks with the mouse and with the keyboard (the theme)', async ({
    page,
  }) => {
    await page.goto('/settings/appearance')
    const theme = page.getByTestId('appearance-theme')
    await expect(theme).toBeEnabled({ timeout: 15000 })
    const before = (await theme.getAttribute('data-value')) ?? 'system'

    try {
      // As tall as the app's text inputs, with the field fill.
      expect((await theme.boundingBox())?.height).toBe(36)

      // Mouse: open, pick Dark.
      const list = await openSelect(theme)
      await expect(list.getByRole('option')).toHaveCount(3)
      const dark = list.locator('[data-value="dark"]')
      // Typed without its diacritic: „Întunecat” starts with an i.
      const darkLetter = (await dark.innerText())
        .normalize('NFD')[0]
        .toLowerCase()
      await dark.click()
      await expect(theme).toHaveAttribute('data-value', 'dark')
      await expect(theme).toHaveAttribute('aria-expanded', 'false')
      await expect(theme).toBeFocused()

      // Keyboard: Down opens on the chosen row, Home/End/Up move, Enter picks.
      await page.keyboard.press('ArrowDown')
      await expect(theme).toHaveAttribute('aria-expanded', 'true')
      expect(await activeValue(page, '[data-testid="appearance-theme"]')).toBe(
        'dark',
      )
      await page.keyboard.press('Home')
      expect(await activeValue(page, '[data-testid="appearance-theme"]')).toBe(
        'system',
      )
      await page.keyboard.press('End')
      await page.keyboard.press('ArrowUp')
      expect(await activeValue(page, '[data-testid="appearance-theme"]')).toBe(
        'light',
      )
      await page.keyboard.press('Enter')
      await expect(theme).toHaveAttribute('data-value', 'light')
      await expect(theme).toHaveAttribute('aria-expanded', 'false')
      await expect(theme).toBeFocused()

      // Typeahead: the first letters of a label jump to it; Escape keeps the value.
      await page.keyboard.press(darkLetter)
      await expect(theme).toHaveAttribute('aria-expanded', 'true')
      expect(await activeValue(page, '[data-testid="appearance-theme"]')).toBe(
        'dark',
      )
      await page.keyboard.press('Escape')
      await expect(theme).toHaveAttribute('aria-expanded', 'false')
      await expect(theme).toHaveAttribute('data-value', 'light')

      // Like a native select, the slide keys stay with a focused trigger:
      // they never reach the page's shortcuts (the projector's next slide).
      await page.evaluate(() => {
        const w = window as Window & { slideKeys?: number }
        w.slideKeys = 0
        window.addEventListener('keydown', () => {
          w.slideKeys = (w.slideKeys ?? 0) + 1
        })
      })
      for (const key of ['ArrowRight', 'ArrowLeft', 'PageDown']) {
        await page.keyboard.press(key)
      }
      expect(
        await page.evaluate(
          () => (window as Window & { slideKeys?: number }).slideKeys,
        ),
      ).toBe(0)
      await expect(theme).toHaveAttribute('data-value', 'light')

      // Tab takes the row the keyboard is on and moves on.
      await page.keyboard.press(' ')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Tab')
      await expect(theme).toHaveAttribute('data-value', 'dark')
      await expect(theme).toHaveAttribute('aria-expanded', 'false')
      await expect(theme).not.toBeFocused()
    } finally {
      await selectOption(theme, before)
    }
  })

  test('searches ignoring case and diacritics, and Escape closes only the list inside a dialog', async ({
    page,
    request,
  }) => {
    const tag = `${Date.now()}`
    const names = [
      `Sfânt ${tag}`,
      `Țară ${tag}`,
      `Ştiri vechi ${tag}`,
      ...Array.from({ length: 6 }, (_, i) => `Lista ${tag} ${i + 1}`),
    ]
    const ids = await createCategories(request, names)
    try {
      await page.goto('/settings/songs/your-songs')
      await page
        .getByRole('button', { name: /^(Export songs|Exportă cântările)$/ })
        .click()
      const dialog = page.locator('dialog[open]')
      await expect(dialog).toBeVisible()
      await dialog.getByText(/^(By category|După categorie)$/).click()

      const picker = dialog.getByTestId('category-picker')
      const list = await openSelect(picker)
      const search = page.getByTestId('category-picker-search')
      await expect(search).toBeFocused()
      // The list renders inside the dialog, above its backdrop.
      await expect(dialog.getByRole('listbox')).toBeVisible()

      const options = list.getByRole('option')
      await search.fill(`sfant ${tag}`)
      await expect(options).toHaveCount(1)
      await expect(options).toHaveText(`Sfânt ${tag}`)
      await search.fill(`TARA ${tag}`)
      await expect(options).toHaveText(`Țară ${tag}`)
      // The legacy cedilla ş is found by a plain s.
      await search.fill(`stiri vechi ${tag}`)
      await expect(options).toHaveText(`Ştiri vechi ${tag}`)

      // A name that isn't there is offered as a new category.
      await search.fill(`Nouă ${tag}`)
      await expect(options).toHaveCount(1)
      await expect(options).toContainText(`Nouă ${tag}`)

      // Escape closes the list, not the dialog around it.
      await page.keyboard.press('Escape')
      await expect(picker).toHaveAttribute('aria-expanded', 'false')
      await expect(dialog).toBeVisible()
      await expect(picker).toBeFocused()

      // Arrows and Enter from the search box pick.
      await picker.press('Enter')
      await search.fill(`lista ${tag}`)
      await expect(list.locator('[role="option"][data-value]')).toHaveCount(6)
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await expect(picker).toHaveAttribute('data-value', String(ids[4]))
      await expect(picker).toContainText(`Lista ${tag} 2`)

      // Then Escape is the dialog's again.
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
    } finally {
      await deleteCategories(request, ids)
    }
  })

  test('shows an empty state, and clears a choice', async ({
    page,
    request,
  }) => {
    const tag = `${Date.now()}`
    const names = Array.from({ length: 8 }, (_, i) => `Grupa ${tag} ${i + 1}`)
    const ids = await createCategories(request, names)
    try {
      await page.goto('/settings/songs/share-songs')
      const picker = page.locator('#song-file-export-category')
      const list = await openSelect(picker)
      await page.keyboard.type(`nimic ${tag}`)
      await expect(list.getByRole('option')).toHaveCount(0)
      await expect(list).toContainText(
        /No matches found\.|Nu s-a găsit niciun rezultat\./,
      )
      await page.keyboard.press('Escape')

      await selectOption(picker, { label: `Grupa ${tag} 3` })
      await expect(picker).toHaveAttribute('data-value', String(ids[2]))
      await page.locator('#song-file-export-category + button').click()
      await expect(picker).toHaveAttribute('data-value', '')
    } finally {
      await deleteCategories(request, ids)
    }
  })

  test('opens as a bottom sheet with large rows on a phone', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/settings/appearance')
    const theme = page.getByTestId('appearance-theme')
    await expect(theme).toBeEnabled({ timeout: 15000 })
    const before = await theme.getAttribute('data-value')

    const list = await openSelect(theme)
    // A modal sheet titled with the field it covers.
    const sheet = page.getByRole('dialog', { name: /^(Theme|Temă)$/ })
    await expect(sheet).toBeVisible()
    await expect(sheet).toBeFocused()
    const box = (await sheet.boundingBox())!
    expect(box.width).toBe(390)
    expect(box.y + box.height).toBeCloseTo(844, 0)
    for (const option of await list.getByRole('option').all()) {
      expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }

    // A tap on the dimmed page closes it and changes nothing.
    await page.mouse.click(195, 80)
    await expect(theme).toHaveAttribute('aria-expanded', 'false')
    await expect(theme).toHaveAttribute('data-value', before ?? '')
  })

  test('picks the mixer type on the Mixing page', async ({ page }) => {
    await page.goto('/mixing?tab=setup')
    const kind = page.locator('#mixing-kind')
    await expect(kind).toBeVisible({ timeout: 15000 })
    await expect(kind).toHaveAttribute('data-value', 'x32')
    await expect(kind).toHaveText(/X32 (or|sau) M32/)
    await selectOption(kind, 'xair')
    await expect(kind).toHaveText(/X Air/)
  })
})
