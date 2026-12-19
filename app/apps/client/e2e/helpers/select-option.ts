import { expect, type Locator } from '@playwright/test'

/**
 * The open list of a `~/ui/select` Select, found from its trigger: the
 * trigger names the list it controls (`aria-controls`) while it's open.
 */
export async function openSelect(trigger: Locator): Promise<Locator> {
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') {
    await trigger.click()
  }
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  const listId = await trigger.getAttribute('aria-controls')
  const list = trigger.page().locator(`[id="${listId}"]`)
  await expect(list).toBeVisible()
  return list
}

/**
 * Picks an option of a Select, the way `selectOption` did on a native
 * select: by value (a string) or by its visible label. Waits for the
 * trigger to show the new value.
 */
export async function selectOption(
  trigger: Locator,
  choice: string | { label: string },
): Promise<void> {
  const list = await openSelect(trigger)
  const option =
    typeof choice === 'string'
      ? list.locator(`[role="option"][data-value="${choice}"]`)
      : list.getByRole('option').filter({ hasText: choice.label }).first()
  await option.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  if (typeof choice === 'string') {
    await expect(trigger).toHaveAttribute('data-value', choice)
  }
}
