import { expect, type Page } from '@playwright/test'

import { openActionsMenu } from './actions-menu'

export type MixingPane = 'browser' | 'detail' | 'changes' | 'agent'

/**
 * Opens or closes one of Mixing's panes on a wide screen the way a person
 * does: Changes and the agent by their name in the control bar, the others
 * (and those, where the bar has no room) in its More menu. Nothing when it is
 * as asked already, whatever an earlier test left.
 */
export async function setMixingPane(
  page: Page,
  id: MixingPane,
  open: boolean,
): Promise<void> {
  const pane = page.getByTestId(`mixing-pane-${id}`)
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
  await expect(pane).toHaveCount(open ? 1 : 0)
}
