import {
  type DefaultAccount,
  PUBLIC_ACCOUNT,
  WORSHIP_TEAM_ACCOUNT,
  WORSHIP_TEAM_LEAD_ACCOUNT,
} from '@church-hub/permissions'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ROLE_TEMPLATES } from '../src/features/users/types'

/**
 * Settings › Users: the Public, Worship team and Worship team lead templates are exactly the
 * permissions of the default accounts the server makes. An account with
 * them shows its template, on its card and in its form, and choosing the
 * template gives an account all of them (Mixing too).
 */

const TEMPLATES: { account: DefaultAccount; label: string }[] = [
  { account: PUBLIC_ACCOUNT, label: 'Public' },
  { account: WORSHIP_TEAM_ACCOUNT, label: 'Worship team' },
  { account: WORSHIP_TEAM_LEAD_ACCOUNT, label: 'Worship team lead' },
]
const createdUsers: number[] = []

test.afterAll(async ({ request }) => {
  for (const id of createdUsers) await request.delete(`/api/users/${id}`)
})

async function addUser(
  request: APIRequestContext,
  name: string,
  permissions: readonly string[],
) {
  const created = await request.post('/api/users', {
    data: { name, permissions },
  })
  expect(created.ok()).toBe(true)
  const id = (await created.json()).data.user.id as number
  createdUsers.push(id)
  return id
}

async function permissionsOf(request: APIRequestContext, id: number) {
  const users = (await (await request.get('/api/users')).json()).data as {
    id: number
    permissions: string[]
  }[]
  return users.find((user) => user.id === id)?.permissions ?? []
}

const sorted = (items: readonly string[]) => [...items].sort()

const card = (page: Page, name: string) =>
  page.getByTestId('user-card').filter({ hasText: name })

async function openForm(page: Page, name: string) {
  await card(page, name)
    .getByRole('button', { name: `Edit — ${name}` })
    .click()
  return page.getByTestId('user-form-dialog')
}

test('the client’s Public, Worship team and Worship team lead templates are the server’s default accounts’ permissions', () => {
  for (const { account } of TEMPLATES) {
    expect(sorted(ROLE_TEMPLATES[account.key]), account.key).toEqual(
      sorted(account.permissions),
    )
  }
})

test.beforeEach(async ({ page }) => {
  await setAppLanguage(page, 'en')
})

for (const { account, label } of TEMPLATES) {
  test(`the ${label} template is the ${account.key} account's permissions: such an account shows it, and choosing it gives them all`, async ({
    page,
    request,
  }) => {
    const stamp = Date.now()
    const holder = `E2E ${label} account ${stamp}`
    const other = `E2E ${label} template ${stamp}`
    await addUser(request, holder, account.permissions)
    const otherId = await addUser(request, other, ['songs.view', 'chat.use'])
    await page.goto('/settings/users')

    await test.step('an account with the default account’s permissions shows its template', async () => {
      await expect(card(page, holder).getByTestId('user-role')).toHaveText(
        label,
      )
      const form = await openForm(page, holder)
      await expect(
        form.getByTestId(`role-template-${account.key}`),
      ).toHaveAttribute('aria-pressed', 'true')
      await form.getByRole('button', { name: 'Cancel' }).first().click()
      await expect(form).toBeHidden()
    })

    await test.step('choosing the template gives an account every one of them', async () => {
      const form = await openForm(page, other)
      await form.getByTestId(`role-template-${account.key}`).click()
      await form.getByRole('button', { name: 'Save' }).click()
      await expect(form).toBeHidden()
      await expect
        .poll(async () => sorted(await permissionsOf(request, otherId)))
        .toEqual(sorted(account.permissions))
      await expect(card(page, other).getByTestId('user-role')).toHaveText(label)
    })
  })
}
