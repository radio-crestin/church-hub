import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { FakeS3 } from './helpers/fake-s3'
import { lanBaseUrl } from './helpers/lan-address'
import { SyncService } from './helpers/sync-service'

/**
 * Wherever a user is picked, the super admin can add one right there, with
 * the Settings › Users form: the account menu, Settings › Phones, and the
 * cloud devices' join link (the share dialog's is in shared-links.spec).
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
  test('the account menu adds a user and opens again with them in it', async ({
    page,
  }) => {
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

  test('Settings › Phones adds a user and shows the code for them', async ({
    page,
  }) => {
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

  test('no one but the super admin is offered to add a user', async ({
    page,
    browser,
  }) => {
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
      await laptopPage.getByRole('button', { name: /^(Account|Cont)$/ }).click()
      await expect(laptopPage.getByRole('menu')).toBeVisible()
      await expect(laptopPage.getByTestId('account-menu-add-user')).toHaveCount(
        0,
      )
    } finally {
      await laptop.close()
      await page.request.delete(`/api/users/${data.user.id}`)
    }
  })
})

test.describe
  .serial('Add user beside the cloud devices’ account', () => {
    test.setTimeout(120_000)

    const s3 = new FakeS3()
    const service = new SyncService()

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await service.start(s3.endpoint)
      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
    })

    test.afterAll(async ({ request }) => {
      await request.delete('/api/sync/cloud')
      await service.dispose()
      await s3.stop()
    })

    test('adds a user and picks them for the join link', async ({ page }) => {
      const name = `E2E Cloud Added ${Date.now()}`
      try {
        await setAppLanguage(page, 'en')
        await page.goto('/settings/phones')
        await addUser(page, 'cloud-device-add-user', name)
        await expect(page.getByTestId('cloud-device-account')).toContainText(
          name,
        )
      } finally {
        await deleteUsersNamed(page.request, name)
      }
    })
  })
