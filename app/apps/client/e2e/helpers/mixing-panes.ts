import { expect, type Page } from '@playwright/test'

export type MixingPane = 'browser' | 'detail' | 'changes' | 'agent'

/**
 * Opens or closes one of Mixing's panes on a wide screen the way a person
 * does: by its name on the edge, or by the × on itself. Nothing when it is
 * as asked already, whatever an earlier test left.
 */
export async function setMixingPane(
  page: Page,
  id: MixingPane,
  open: boolean,
): Promise<void> {
  const pane = page.getByTestId(`mixing-pane-${id}`)
  const tab = page.getByTestId(`workspace-edge-tab-${id}`)
  await expect(pane.or(tab)).toBeVisible()
  if ((await pane.isVisible()) !== open) {
    await (open ? tab : pane.getByRole('button', { name: /^(Close|Închide) / }))
      .first()
      .click()
  }
  await expect(pane).toHaveCount(open ? 1 : 0)
}
