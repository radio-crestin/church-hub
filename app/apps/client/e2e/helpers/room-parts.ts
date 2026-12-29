import type { Page } from '@playwright/test'

/** Goes to a part of the room's page: its tab, then the part, both by name. */
export async function openRoomPart(
  page: Page,
  tab: 'plan' | 'measure',
  part: 'floor' | 'view3d' | 'pictures' | 'measurement' | 'acoustics',
): Promise<void> {
  await page.getByTestId(`room-tab-${tab}`).click()
  await page.getByTestId(`room-part-${part}`).click()
}
