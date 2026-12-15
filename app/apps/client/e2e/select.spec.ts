import { expect, type Page, test } from '@playwright/test'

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
})
