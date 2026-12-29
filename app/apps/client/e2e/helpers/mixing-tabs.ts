import type { Page } from '@playwright/test'

export type MixingTab = 'mixer' | 'agents' | 'recordings' | 'rooms'

/** One of the tabs at the top of Mixer. */
export const mixingTab = (page: Page, tab: MixingTab) =>
  page.getByTestId(`mixing-tab-${tab}`)

/** Goes to one of Mixer's pages by its tab. */
export const openMixingTab = (page: Page, tab: MixingTab) =>
  mixingTab(page, tab).click()

/** The tabs in the row, by name, from left to right. */
export const tabsShown = (page: Page): Promise<string[]> =>
  page.locator('[role=tab][data-testid^="mixing-tab-"]').evaluateAll((tabs) =>
    tabs
      .map((tab) => ({
        left: tab.getBoundingClientRect().left,
        name: tab.textContent?.trim() ?? '',
      }))
      .sort((a, b) => a.left - b.left)
      .map(({ name }) => name),
  )
