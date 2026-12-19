import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { lanBaseUrl } from './helpers/lan-address'

/**
 * Wherever a user is picked, the super admin can add one right there, with
 * the Settings › Users form: the account menu and Settings › Phones (the
 * share dialog's is in shared-links.spec).
 * No one else sees it.
 */

/** Fills the Add user form opened by `trigger` and makes the user. */
async function addUser(page: Page, trigger: string, name: string) {
  await page.getByTestId(trigger).click()
  const form = page.getByTestId('user-form-dialog')
  await expect(form.getByRole('heading', { name: 'Add user' })).toBeVisible()
  await form.locator('#user-name').fill(name)
  await form.getByRole('button', { name: 'Create user' }).click()
  await expect(form).toBeHidden()
}

async function deleteUsersNamed(request: APIRequestContext, name: string) {
  const users = (await (await request.get('/api/users')).json()).data as {
    id: number
    name: string
  }[]
  for (const user of users.filter((one) => one.name === name)) {
    await request.delete(`/api/users/${user.id}`)
  }
}

test.describe('Add user beside the user pickers', () => {
  test('only the super admin is offered to add a user, from the account menu and Settings › Phones', async ({
    page,
    browser,
  }) => {
    await test.step('the account menu adds a user and opens again with them in it', async () => {
      const name = `E2E Menu Added ${Date.now()}`
      try {
        await setAppLanguage(page, 'en')
        await page.goto('/settings/profile')
        await page.getByRole('button', { name: 'Account', exact: true }).click()
        await addUser(page, 'account-menu-add-user', name)
        const menu = page.getByRole('menu')
        await expect(menu.getByRole('button', { name })).toBeVisible()
      } finally {
        await deleteUsersNamed(page.request, name)
      }
    })
    await test.step('Settings › Phones adds a user and shows the code for them', async () => {
      const name = `E2E Phone Added ${Date.now()}`
      try {
        await setAppLanguage(page, 'en')
        await page.goto('/settings/phones')
        await addUser(page, 'phone-add-user', name)
        await expect(page.getByTestId('phone-account')).toContainText(name)
      } finally {
        await deleteUsersNamed(page.request, name)
      }
    })
    await test.step('no one but the super admin is offered to add a user', async () => {
      const created = await page.request.post('/api/users', {
        data: {
          name: `E2E Not Admin ${Date.now()}`,
          permissions: ['control_room.view', 'users.view', 'users.edit'],
        },
      })
      const { data } = await created.json()
      const laptop = await browser.newContext({
        storageState: { cookies: [], origins: [] },
      })
      try {
        const laptopPage = await laptop.newPage()
        await laptopPage.goto(
          `${lanBaseUrl()}/api/auth/user/${encodeURIComponent(data.token)}`,
        )
        await laptopPage.getByRole('button', { name: /Sign in/ }).click()
        await laptopPage.waitForURL(/\/$/)
        await laptopPage
          .getByRole('button', { name: /^(Account|Cont)$/ })
          .click()
        await expect(laptopPage.getByRole('menu')).toBeVisible()
        await expect(
          laptopPage.getByTestId('account-menu-add-user'),
        ).toHaveCount(0)
      } finally {
        await laptop.close()
        await page.request.delete(`/api/users/${data.user.id}`)
      }
    })
  })
})
