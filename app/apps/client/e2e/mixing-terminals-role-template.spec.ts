import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * A terminal runs a shell on this computer (CH-282), so its permissions are
 * granted one account at a time: the Administrator template gives every
 * other permission, Mixing's setup included, but neither terminal one.
 */
test('the Administrator template grants everything but the terminals', async ({
  page,
}) => {
  const name = `E2E Template Admin ${Date.now()}`
  try {
    await setAppLanguage(page, 'en')
    await page.goto('/settings/profile')
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.getByTestId('account-menu-add-user').click()
    const form = page.getByTestId('user-form-dialog')
    await form.locator('#user-name').fill(name)
    await form
      .getByRole('button', { name: 'Administrator', exact: true })
      .click()
    await form.getByRole('button', { name: 'Create user' }).click()
    // An administrator controls everything, so making one asks first.
    await page
      .getByTestId('user-administrator-confirm')
      .getByRole('button', { name: 'Give administrator access' })
      .click()
    await expect(form).toBeHidden()

    const users = (await (await page.request.get('/api/users')).json())
      .data as { name: string; permissions: string[] }[]
    const made = users.find((user) => user.name === name)
    expect(made?.permissions).toEqual(
      expect.arrayContaining(['mixing.view', 'mixing.setup', 'users.edit']),
    )
    expect(made?.permissions).not.toContain('mixing.terminals_watch')
    expect(made?.permissions).not.toContain('mixing.terminals_run')
  } finally {
    const users = (await (await page.request.get('/api/users')).json())
      .data as { id: number; name: string }[]
    for (const user of users.filter((one) => one.name === name)) {
      await page.request.delete(`/api/users/${user.id}`)
    }
  }
})
