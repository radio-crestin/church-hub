import { expect, type Page } from '@playwright/test'

import { selectAction } from './actions-menu'

export type MixingPane = 'browser' | 'detail' | 'changes' | 'agent'

/**
 * Opens or closes one of Mixing's panes on a wide screen the way a person
 * does: by its name in the control bar (in its More menu where the bar has
 * no room for it), or by the × on itself. Nothing when it is as asked
 * already, whatever an earlier test left.
 */
export async function setMixingPane(
  page: Page,
  id: MixingPane,
  open: boolean,
): Promise<void> {
  const pane = page.getByTestId(`mixing-pane-${id}`)
  const name = page.getByTestId(`mixing-pane-button-${id}`)
  await expect(name).toHaveAttribute('aria-pressed', /true|false/)
  if ((await name.getAttribute('aria-pressed')) !== String(open)) {
    if (!open) {
      await pane.getByRole('button', { name: /^(Close|Închide) / }).click()
    } else if (await name.isVisible()) {
      await name.click()
    } else {
      await selectAction(
        page,
        'mixing-actions-menu',
        `mixing-pane-toggle-${id}`,
      )
    }
  }
  await expect(pane).toHaveCount(open ? 1 : 0)
}
