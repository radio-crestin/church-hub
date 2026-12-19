import { expect, type Page } from '@playwright/test'

/**
 * Opens the Mixing page's agent pane, then one of its sections (playbooks,
 * proposals, changes, pages): shown again if hidden, unfolded if collapsed, whatever
 * layout an earlier test or agent left on this computer.
 */
export async function openAgentSection(
  page: Page,
  id: 'playbooks' | 'proposals' | 'changes' | 'pages',
) {
  const pane = page.getByTestId('mixing-pane-toggle-agent')
  if ((await pane.getAttribute('aria-pressed')) !== 'true') await pane.click()
  const toggle = page.getByTestId(`mixing-agent-section-${id}-toggle`)
  const show = page.getByTestId(`mixing-agent-show-${id}`)
  await expect(toggle.or(show)).toBeVisible()
  if (await show.isVisible()) await show.click()
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click()
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
}
