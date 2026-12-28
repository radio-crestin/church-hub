import { expect, type Page } from '@playwright/test'

import { openActionsMenu } from './actions-menu'

/** A channel's sound under the faders; the others at the right, one at a time. */
export type MixingPane = 'detail' | 'changes' | 'agent' | 'guides'

export const mixingPane = (page: Page, id: MixingPane) =>
  page.getByTestId(`mixing-pane-${id}`)

/** Presses an open pane's own Close, whatever it is called now. */
export async function closeMixingPane(
  page: Page,
  id: MixingPane,
): Promise<void> {
  await mixingPane(page, id)
    .getByRole('button', { name: /^Close / })
    .click()
  await expect(mixingPane(page, id)).toHaveCount(0)
}

/**
 * Opens or closes a panel at the right of the faders on a wide screen the way
 * a person does: by its name in the control bar, or in More where the bar has
 * no room for it. Nothing when it is as asked already, whatever an earlier
 * test left.
 */
export async function setMixingPane(
  page: Page,
  id: 'changes' | 'agent',
  open: boolean,
): Promise<void> {
  const name = page.getByTestId(`mixing-bar-pane-${id}`)
  await expect(page.getByTestId('mixing-actions-menu')).toBeVisible()
  if (await name.isVisible()) {
    if ((await name.getAttribute('aria-pressed')) !== String(open)) {
      await name.click()
    }
  } else {
    const menu = await openActionsMenu(page, 'mixing-actions-menu')
    const item = menu.getByTestId(`mixing-pane-toggle-${id}`)
    if ((await item.getAttribute('aria-checked')) !== String(open)) {
      await item.click()
    } else {
      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
    }
  }
  await expect(mixingPane(page, id)).toHaveCount(open ? 1 : 0)
}

/** Presses a strip's name: its sound opens under the faders, in a sheet on a phone. */
export async function openStrip(page: Page, strip: string): Promise<void> {
  await page.getByTestId(`mixing-strip-${strip}-select`).click()
  await expect(mixingPane(page, 'detail')).toBeVisible()
}
