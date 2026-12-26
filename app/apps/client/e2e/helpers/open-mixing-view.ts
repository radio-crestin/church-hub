import type { Page } from '@playwright/test'

/** Goes to one of Mixing's views from the sidebar, opening their list first if it is closed. */
export async function openMixingView(page: Page, view: string): Promise<void> {
  const toggle = page.getByTestId('sidebar-submenu-toggle')
  if ((await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click()
  }
  await page.getByTestId(`sidebar-mixing-view-${view}`).click()
}
