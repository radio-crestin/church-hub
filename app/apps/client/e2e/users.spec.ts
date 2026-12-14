import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ROLE_TEMPLATES } from '../src/features/users/types'
import roSettings from '../src/i18n/locales/ro/settings.json' with {
  type: 'json',
}

const RO_USERS = roSettings.sections.users

test.describe('User Management', () => {
  test('clicking a user row opens the edit modal pre-filled', async ({
    page,
    request,
  }) => {
    const name = `E2E Click ${Date.now()}`
    const create = await request.post('/api/users', {
      data: { name, permissions: ['songs.view'] },
    })
    const userId = (await create.json()).data.user.id as number

    try {
      await page.goto('/settings/users')
      await page.waitForLoadState('networkidle')

      // The whole card is a click target (an overlay button whose accessible
      // name embeds the user's name). Clicking it opens the edit modal.
      await page.getByRole('button', { name: new RegExp(name) }).click()

      // Modal: title, the name pre-filled, and Save + Close in the footer.
      await expect(
        page.getByRole('heading', { name: /edit user|editează utilizator/i }),
      ).toBeVisible({ timeout: 10000 })
      await expect(page.locator('#user-name')).toHaveValue(name)
      await expect(
        page.getByRole('button', { name: /save changes|salvează/i }),
      ).toBeVisible()
      await expect(
        page.getByRole('button', { name: /^close$|^închide$/i }),
      ).toBeVisible()
    } finally {
      await request.delete(`/api/users/${userId}`)
    }
  })

  test('can view the list of users via API', async ({ request }) => {
    const response = await request.get('/api/users')
    expect(response.status()).toBe(200)

    const json = await response.json()
    expect(json).toHaveProperty('data')
    expect(Array.isArray(json.data)).toBe(true)
  })

  test('can create a user via API', async ({ request }) => {
    const response = await request.post('/api/users', {
      data: {
        name: `E2E Test User ${Date.now()}`,
      },
    })

    expect([200, 201]).toContain(response.status())

    const json = await response.json()
    expect(json).toHaveProperty('data')
    expect(json.data).toHaveProperty('user')
    expect(json.data).toHaveProperty('token')
    expect(typeof json.data.token).toBe('string')

    // Clean up
    const userId = json.data.user.id
    await request.delete(`/api/users/${userId}`)
  })

  test('a card names the role its permissions match, dates read in the app language, and the QR stays private', async ({
    page,
    request,
    playwright,
    baseURL,
  }) => {
    const name = `E2E Presenter ${Date.now()}`
    const create = await request.post('/api/users', {
      data: { name, permissions: ROLE_TEMPLATES.presenter },
    })
    const userId = (await create.json()).data.user.id as number
    // Signed in once from elsewhere, so the card has a last-used date.
    const device = await playwright.request.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      expect(
        (await device.post('/api/auth/login', { data: { userId } })).ok(),
      ).toBe(true)
      expect((await device.get('/api/auth/me')).ok()).toBe(true)

      await setAppLanguage(page, 'ro')
      await page.goto('/settings/users')
      const card = page.getByTestId('user-card').filter({ hasText: name })
      await expect(card.getByTestId('user-role')).toHaveText(
        RO_USERS.roles.presenter,
      )
      await expect(card).toContainText(
        `${RO_USERS.lastUsed}: ${new Date().toLocaleDateString('ro')}`,
      )

      await card.getByTitle(RO_USERS.actions.showQRCode).click()
      await expect(page.getByTestId('user-qr-private')).toHaveText(
        RO_USERS.modals.qrCode.private,
      )
    } finally {
      await device.dispose()
      await request.delete(`/api/users/${userId}`)
    }
  })
})
