import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { lanBaseUrl } from './helpers/lan-address'

/**
 * "Share", step by step, for access to the app: pick the user, name the
 * link, keep it on the church network under the advanced settings; the
 * link signs whoever opens it in as that user. Settings › Shared links
 * lists every link, screens' and access ones, to copy again or delete.
 */

/** Who the page's browser is signed in as, as the app asks. */
const signedInAs = (page: Page) =>
  page.evaluate(async () => {
    const res = await fetch('/api/auth/me', { credentials: 'include' })
    return ((await res.json()) as { data: { name: string } | null }).data?.name
  })

test.describe('Shared links', () => {
  test('an access link, made step by step, signs in as the user until deleted from Shared links; only the super admin, who may list and add users, is offered one', async ({
    page,
    browser,
  }) => {
    await test.step('an access link, made step by step, signs in as the user until deleted from Shared links', async () => {
      const name = `E2E Shared Access ${Date.now()}`
      const created = await page.request.post('/api/users', {
        data: { name, permissions: ['songs.view', 'control_room.view'] },
      })
      const userId = (await created.json()).data.user.id as number
      try {
        await setAppLanguage(page, 'en')
        await page.goto('/present')
        await page.getByTestId('control-room-share-live').click()
        const modal = page.getByTestId('share-dialog')
        await modal.getByTestId('share-kind-access').click()
        await expect(modal.getByRole('heading', { level: 2 })).toHaveText(
          'Choose the user',
        )

        // Off the cloud, a link from anywhere can't be made: it says so.
        await expect(modal.getByTestId('access-link-cloud-off')).toBeVisible()
        await expect(modal.getByTestId('access-link-create')).toHaveCount(0)
        // It offers the church network instead, under the advanced settings.
        await modal.getByTestId('access-link-use-network').click()
        await expect(modal.getByTestId('access-link-cloud-off')).toHaveCount(0)
        await expect(
          modal.getByTestId('access-link-network-only'),
        ).toHaveAttribute('aria-checked', 'true')

        // No user is picked for the operator: they choose who it signs in as.
        const create = modal.getByTestId('access-link-create')
        await expect(create).toBeDisabled()
        const option = modal.locator(
          `[data-testid="access-user-option"][data-user-id="${userId}"]`,
        )
        await option.click()
        await expect(option.getByRole('radio')).toBeChecked()
        await modal.getByTestId('access-link-name').fill('Ana’s laptop')
        await create.click()

        await expect(modal.getByRole('heading', { level: 2 })).toHaveText(
          `Access as ${name}`,
        )
        const url = await modal.getByTestId('access-link-url').inputValue()
        expect(url).toMatch(/\/api\/auth\/user\/acc_/)
        await expect(modal.getByTestId('access-link-url-qr')).toBeVisible()
        await expect(modal.getByTestId('access-link-hint')).toHaveText(
          `Whoever opens it is signed in as ${name} until you delete the link. It works only on the church network.`,
        )
        // Not opened here: it would sign this browser in as the user.
        await expect(modal.getByTestId('share-screen-open')).toHaveCount(0)

        // A laptop on the church network opens it and is signed in as the user.
        const laptop = await browser.newContext({
          storageState: { cookies: [], origins: [] },
        })
        const laptopPage = await laptop.newPage()
        await laptopPage.goto(`${lanBaseUrl()}${new URL(url).pathname}`)
        await expect(
          laptopPage.getByText(`Sign in on this device as ${name}?`),
        ).toBeVisible()
        await laptopPage.getByRole('button', { name: /Sign in/ }).click()
        await laptopPage.waitForURL(/\/$/)
        await expect.poll(() => signedInAs(laptopPage)).toBe(name)

        // Every link is on Settings › Shared links, to copy again or delete.
        await modal.getByTestId('share-all-links').click()
        await expect(page).toHaveURL(/\/settings\/shared-links$/)
        const row = page
          .getByTestId('access-link')
          .filter({ hasText: 'Ana’s laptop' })
        await expect(row).toContainText(name)
        await expect(row).toContainText('Church network')
        await page
          .context()
          .grantPermissions(['clipboard-read', 'clipboard-write'])
        // The copy button says so in place, then offers to copy again.
        const copy = row.getByTestId('access-link-copy')
        await copy.click()
        await expect(copy).toHaveAttribute('data-copied', 'true')
        await expect(copy).toHaveAccessibleName('Copied')
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
          url,
        )
        await expect(copy).toHaveAttribute('data-copied', 'false')
        await expect(copy).toHaveAccessibleName('Copy')

        await row.getByTestId('access-link-delete').click()
        await row.getByTestId('access-link-delete-confirm').click()
        await expect(row).toHaveCount(0)
        await expect.poll(() => signedInAs(laptopPage)).not.toBe(name)
        await laptop.close()
      } finally {
        await page.request.delete(`/api/users/${userId}`)
      }
    })
    await test.step('only the super admin, who may list and add users, is offered access to the app', async () => {
      const created = await page.request.post('/api/users', {
        data: {
          name: `E2E Screen Sharer ${Date.now()}`,
          permissions: [
            'control_room.view',
            'displays.edit',
            'users.view',
            'users.edit',
          ],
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
        await laptopPage.goto(`${lanBaseUrl()}/present`)
        await laptopPage.getByTestId('control-room-share-live').click()
        // A screen is all there is to share: the dialog starts on its step.
        const modal = laptopPage.getByTestId('share-dialog')
        await expect(modal.getByTestId('share-step-screen')).toBeVisible()
        await expect(modal.getByTestId('share-kind-access')).toHaveCount(0)
      } finally {
        await laptop.close()
        await page.request.delete(`/api/users/${data.user.id}`)
      }
    })
  })
})
