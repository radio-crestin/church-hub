import { ALL_PERMISSIONS, ROLE_TEMPLATES } from '@church-hub/permissions'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Settings › Users: making someone an administrator (every permission: they
 * control everything) asks first, in a second dialog with a danger button,
 * whether they are added or an account is changed to one. Cancelling keeps
 * the form as it was; any other role, or an administrator edited again,
 * saves at once.
 */

const stamp = Date.now()
const createdNames: string[] = []

interface User {
  id: number
  name: string
  permissions: string[]
}

async function users(request: APIRequestContext) {
  return (await (await request.get('/api/users')).json()).data as User[]
}

async function addUser(
  request: APIRequestContext,
  name: string,
  permissions: readonly string[],
) {
  createdNames.push(name)
  const created = await request.post('/api/users', {
    data: { name, permissions },
  })
  expect(created.ok(), await created.text()).toBe(true)
}

const sorted = (items: readonly string[]) => [...items].sort()

const confirm = (page: Page) => page.getByTestId('user-administrator-confirm')

async function openEdit(page: Page, name: string) {
  await page
    .getByTestId('user-card')
    .filter({ hasText: name })
    .getByRole('button', { name: `Edit — ${name}` })
    .click()
  return page.getByTestId('user-form-dialog')
}

test.beforeEach(async ({ page }) => {
  await setAppLanguage(page, 'en')
  await page.goto('/settings/users')
})

test.afterAll(async ({ request }) => {
  for (const user of await users(request)) {
    if (createdNames.includes(user.name)) {
      await request.delete(`/api/users/${user.id}`)
    }
  }
})

test('adding an administrator asks first, with a danger button', async ({
  page,
  request,
}) => {
  const name = `E2E New administrator ${stamp}`
  createdNames.push(name)
  await page.getByRole('button', { name: 'Add user' }).click()
  const form = page.getByTestId('user-form-dialog')
  await form.locator('#user-name').fill(name)
  await form.getByTestId('role-template-admin').click()

  await test.step('Create user asks, naming what they will control', async () => {
    await form.getByRole('button', { name: 'Create user' }).click()
    await expect(confirm(page)).toBeVisible()
    await expect(confirm(page)).toContainText(
      `Give “${name}” administrator access?`,
    )
    await expect(confirm(page)).toContainText('will control everything')
    await expect(
      confirm(page).getByRole('button', { name: 'Give administrator access' }),
    ).toHaveClass(/bg-danger-fill/)
  })

  await test.step('Cancel goes back to the form; no one is added', async () => {
    await confirm(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(confirm(page)).toBeHidden()
    await expect(form).toBeVisible()
    await expect(form.locator('#user-name')).toHaveValue(name)
    expect((await users(request)).some((user) => user.name === name)).toBe(
      false,
    )
  })

  await test.step('confirming adds them with every permission but the terminal ones', async () => {
    await form.getByRole('button', { name: 'Create user' }).click()
    await confirm(page)
      .getByRole('button', { name: 'Give administrator access' })
      .click()
    await expect(form).toBeHidden()
    const added = (await users(request)).find((user) => user.name === name)
    expect(sorted(added?.permissions ?? [])).toEqual(
      sorted(ROLE_TEMPLATES.admin),
    )
  })
})

test('making an account an administrator asks; other roles and an administrator edited again do not', async ({
  page,
  request,
}) => {
  const presenter = `E2E Becomes administrator ${stamp}`
  const admin = `E2E Already administrator ${stamp}`
  await addUser(request, presenter, ['songs.view'])
  await addUser(request, admin, ALL_PERMISSIONS)
  await page.reload()

  await test.step('another role saves at once', async () => {
    const form = await openEdit(page, presenter)
    await form.getByTestId('role-template-presenter').click()
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(form).toBeHidden()
    await expect(confirm(page)).toHaveCount(0)
  })

  await test.step('changing it to Administrator asks first', async () => {
    const form = await openEdit(page, presenter)
    await form.getByTestId('role-template-admin').click()
    await form.getByRole('button', { name: 'Save' }).click()
    await confirm(page)
      .getByRole('button', { name: 'Give administrator access' })
      .click()
    await expect(form).toBeHidden()
    await expect
      .poll(async () =>
        sorted(
          (await users(request)).find((user) => user.name === presenter)
            ?.permissions ?? [],
        ),
      )
      .toEqual(sorted(ROLE_TEMPLATES.admin))
  })

  await test.step('an administrator edited again saves at once', async () => {
    const form = await openEdit(page, admin)
    await form.locator('#user-name').fill(`${admin} renamed`)
    createdNames.push(`${admin} renamed`)
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(form).toBeHidden()
    await expect(confirm(page)).toHaveCount(0)
  })
})
