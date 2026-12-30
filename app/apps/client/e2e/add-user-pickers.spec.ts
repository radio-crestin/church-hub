import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { lanBaseUrl } from './helpers/lan-address'
import { openAccessLink, signInFromLan } from './helpers/lan-device'

/**
 * Wherever a user is picked, the super admin can add one right there, with
 * the Settings › Users form: the account menu and Settings › Phones (the
 * share dialog's is in shared-links.spec).
 * No one else sees it, nor the super admin's own device before it came by a
 * new code (CH-443).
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
        await signInFromLan(laptopPage, data.token)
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

  test('the super admin’s device whose sign-in others may have copied is offered none, and says why its access links are not listed', async ({
    page,
    browser,
  }) => {
    const { data: users } = await (await page.request.get('/api/users')).json()
    const admin = (users as { id: number; isSuperAdmin: boolean }[]).find(
      ({ isSuperAdmin }) => isSuperAdmin,
    )
    const created = await page.request.post('/api/access-links', {
      data: { userId: admin?.id, name: 'Choir tablet', networkOnly: true },
    })
    const { data: link } = await created.json()
    const tablet = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    })
    try {
      const device = await tablet.newPage()
      await setAppLanguage(device, 'en')
      await openAccessLink(device, link.url)
      await device.goto(`${lanBaseUrl()}/settings/shared-links`)
      const links = device.getByTestId('shared-links-access')
      await expect(links.getByTestId('new-code-note')).toContainText(
        'access links',
      )
      await expect(links.getByRole('button')).toHaveCount(0)

      await device.getByRole('button', { name: 'Account', exact: true }).click()
      await expect(device.getByRole('menu')).toBeVisible()
      await expect(device.getByTestId('account-menu-add-user')).toHaveCount(0)
    } finally {
      await tablet.close()
      await page.request.delete(`/api/access-links/${link.id}`)
    }
  })
})
