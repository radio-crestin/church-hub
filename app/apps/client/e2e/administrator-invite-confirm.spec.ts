import { ALL_PERMISSIONS } from '@church-hub/permissions'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * An invite (a link or QR code that signs someone in) for an administrator's
 * account asks first, in a dialog with a danger button: whoever gets it
 * controls everything. Settings › Users' QR code, Settings › Phones' code
 * for an account picked from the list, and Join with a link's "Create link"
 * all ask; another role's invite shows at once.
 */

const stamp = Date.now()
const createdIds: number[] = []

interface Created {
  id: number
  token: string
}

async function addUser(
  request: APIRequestContext,
  name: string,
  permissions: readonly string[],
): Promise<Created> {
  const created = await request.post('/api/users', {
    data: { name, permissions },
  })
  expect(created.ok(), await created.text()).toBe(true)
  const { data } = await created.json()
  createdIds.push(data.user.id)
  return { id: data.user.id, token: data.token }
}

const confirm = (page: Page) => page.getByTestId('administrator-invite-confirm')

async function expectDangerAsk(page: Page, name: string) {
  await expect(confirm(page)).toBeVisible()
  await expect(confirm(page)).toContainText('Invite with administrator access?')
  await expect(confirm(page)).toContainText(
    `“${name}” is an administrator. Whoever signs in with this link or QR code will control everything`,
  )
  await expect(
    confirm(page).getByRole('button', { name: 'Show the link' }),
  ).toHaveClass(/bg-danger-fill/)
}

test.beforeEach(async ({ page }) => {
  await setAppLanguage(page, 'en')
})

test.afterAll(async ({ request }) => {
  for (const id of createdIds) await request.delete(`/api/users/${id}`)
})

test('Settings › Users: an administrator’s QR code asks first; another role’s shows at once', async ({
  page,
  request,
}) => {
  const admin = `E2E Invite administrator ${stamp}`
  const singer = `E2E Invite singer ${stamp}`
  await addUser(request, admin, ALL_PERMISSIONS)
  await addUser(request, singer, ['songs.view'])
  await page.goto('/settings/users')
  const qrOf = (name: string) =>
    page
      .getByTestId('user-card')
      .filter({ hasText: name })
      .getByRole('button', { name: 'Show QR code' })
  const qrCode = page.getByTestId('user-qr-private')

  await test.step('another role: the code at once', async () => {
    await qrOf(singer).click()
    await expect(qrCode).toBeVisible()
    await expect(confirm(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Done' }).click()
  })

  await test.step('an administrator: asked first; Cancel shows nothing', async () => {
    await qrOf(admin).click()
    await expectDangerAsk(page, admin)
    await confirm(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(confirm(page)).toHaveCount(0)
    await expect(qrCode).toHaveCount(0)
  })

  await test.step('confirming shows the code', async () => {
    await qrOf(admin).click()
    await confirm(page).getByRole('button', { name: 'Show the link' }).click()
    await expect(qrCode).toBeVisible()
  })
})

test('Settings › Phones: picking an administrator’s account asks first; Cancel keeps the account before', async ({
  page,
  request,
}) => {
  const admin = `E2E Phone administrator ${stamp}`
  const singer = `E2E Phone singer ${stamp}`
  const adminUser = await addUser(request, admin, ALL_PERMISSIONS)
  const singerUser = await addUser(request, singer, ['songs.view'])
  await page.goto('/settings/phones')
  const pick = async (name: string) => {
    await page.getByTestId('phone-account').click()
    await page
      .getByTestId('phone-account-option')
      .filter({ hasText: name })
      .click()
  }
  const qr = page.getByTestId('pairing-qr')
  const tokenIn = (token: string) =>
    new RegExp(`/api/auth/user/${encodeURIComponent(token)}`)

  await test.step('another role: its code at once', async () => {
    await pick(singer)
    await expect(confirm(page)).toHaveCount(0)
    await expect(qr).toHaveAttribute('data-url', tokenIn(singerUser.token))
  })

  await test.step('an administrator: asked; Cancel keeps the singer’s code', async () => {
    await pick(admin)
    await expectDangerAsk(page, admin)
    await confirm(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(confirm(page)).toHaveCount(0)
    await expect(qr).toHaveAttribute('data-url', tokenIn(singerUser.token))
  })

  await test.step('confirming shows the administrator’s code', async () => {
    await pick(admin)
    await confirm(page).getByRole('button', { name: 'Show the link' }).click()
    await expect(qr).toHaveAttribute('data-url', tokenIn(adminUser.token))
  })
})

test('Join with a link: “Create link” for an administrator asks first', async ({
  page,
  request,
}) => {
  const admin = `E2E Link administrator ${stamp}`
  const singer = `E2E Link singer ${stamp}`
  const adminUser = await addUser(request, admin, ALL_PERMISSIONS)
  const singerUser = await addUser(request, singer, ['songs.view'])

  // The computer on Church Hub Cloud, with Access from anywhere on: only
  // the links it hands out matter here, so the cloud answers are the test's.
  const minted: number[] = []
  await page.route('**/api/sync/status', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    body.data = {
      ...body.data,
      transport: 'cloud',
      cloud: {
        churchId: 'e2e-church',
        serviceUrl: 'https://sync.invalid',
        seq: 0,
        ownerEmail: null,
        serverConflict: null,
        profile: null,
      },
    }
    await route.fulfill({ response, json: body })
  })
  await page.route('**/api/remote-access', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch()
    const body = await response.json()
    body.data = { ...body.data, enabled: true }
    await route.fulfill({ response, json: body })
  })
  await page.route('**/api/sync/cloud/devices', async (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: { data: [] } })
    }
    const { userId } = route.request().postDataJSON() as { userId: number }
    minted.push(userId)
    await route.fulfill({
      json: {
        data: {
          deviceId: `device-${userId}`,
          joinUrl: `https://hub.invalid/e2e/join#t=user-${userId}`,
        },
      },
    })
  })

  await page.goto('/settings/phones')
  const pick = async (id: number) => {
    await page.getByTestId('cloud-device-account').click()
    await page
      .locator(
        `[data-testid="cloud-device-account-option"][data-value="${id}"]`,
      )
      .click()
  }
  const create = page.getByTestId('cloud-device-create')
  const link = page.getByTestId('join-qr')

  await test.step('another role: the link at once', async () => {
    await pick(singerUser.id)
    await create.click()
    await expect(confirm(page)).toHaveCount(0)
    await expect(link).toBeVisible()
    expect(minted).toEqual([singerUser.id])
    await page.getByRole('button', { name: 'Add another device' }).click()
  })

  await test.step('an administrator: asked; Cancel makes no link', async () => {
    await pick(adminUser.id)
    await create.click()
    await expectDangerAsk(page, admin)
    await confirm(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(confirm(page)).toHaveCount(0)
    await expect(link).toHaveCount(0)
    expect(minted).toEqual([singerUser.id])
  })

  await test.step('confirming makes the administrator’s link', async () => {
    await create.click()
    await confirm(page).getByRole('button', { name: 'Show the link' }).click()
    await expect(link).toBeVisible()
    expect(minted).toEqual([singerUser.id, adminUser.id])
  })
})
