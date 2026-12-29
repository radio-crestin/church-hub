import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { lanBaseUrl } from './helpers/lan-address'

/**
 * "Share" (RO "Invită") is in the chat too, beside the Control Room's: it
 * opens straight on access to the app, the Worship team account already
 * picked, the one a member of the team joins the chat with. The operator
 * may still pick another user. Only the super admin, who may give access,
 * sees it.
 */

interface ListedUser {
  id: number
  name: string
  token: string
  isActive: boolean
  defaultAccount: 'public' | 'worship_team' | null
}

test('the chat’s Share opens on access with the Worship team picked; only the super admin sees it', async ({
  page,
  browser,
}) => {
  const users = (await (await page.request.get('/api/users')).json())
    .data as ListedUser[]
  const worshipTeam = users.find(
    (user) => user.defaultAccount === 'worship_team',
  )
  expect(worshipTeam, 'the Worship team account').toBeTruthy()
  const team = worshipTeam as ListedUser
  expect(users.filter((user) => user.defaultAccount === 'public')).toHaveLength(
    1,
  )

  await test.step('it opens on access, the Worship team picked, and makes its link', async () => {
    await setAppLanguage(page, 'en')
    await page.goto('/chat')
    await page.getByTestId('chat-invite').click()
    const modal = page.getByTestId('share-dialog')
    // No "what to share" step: access to the app is what the chat shares.
    await expect(modal.getByTestId('share-step-access')).toBeVisible()
    await expect(modal.getByRole('heading', { level: 2 })).toHaveText(
      'Choose the user',
    )
    const option = (id: number) =>
      modal.locator(`[data-testid="access-user-option"][data-user-id="${id}"]`)
    await expect(option(team.id).getByRole('radio')).toBeChecked()

    // Another pick still wins over the preselection.
    const other = users.find(
      (user) => user.isActive && user.id !== team.id,
    ) as ListedUser
    await option(other.id).click()
    await expect(option(other.id).getByRole('radio')).toBeChecked()
    await expect(option(team.id).getByRole('radio')).not.toBeChecked()
    await option(team.id).click()

    await modal.getByTestId('access-link-use-network').click()
    await modal.getByTestId('access-link-create').click()
    await expect(modal.getByRole('heading', { level: 2 })).toHaveText(
      `Access as ${team.name}`,
    )
    const url = await modal.getByTestId('access-link-url').inputValue()
    const links = (await (await page.request.get('/api/access-links')).json())
      .data as { id: string; url: string; userId: number }[]
    const made = links.find((link) => link.url === url)
    expect(made?.userId).toBe(team.id)
    await page.request.delete(`/api/access-links/${made?.id}`)
  })

  await test.step('a member of the Worship team, who may chat but not give access, doesn’t see it', async () => {
    const phone = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    })
    try {
      const phonePage = await phone.newPage()
      await phonePage.goto(
        `${lanBaseUrl()}/api/auth/user/${encodeURIComponent(team.token)}`,
      )
      await phonePage.getByRole('button', { name: /Sign in/ }).click()
      await phonePage.waitForURL(/\/$/)
      await phonePage.goto(`${lanBaseUrl()}/chat`)
      await expect(phonePage.getByTestId('chat-page')).toBeVisible()
      await expect(phonePage.getByTestId('chat-invite')).toHaveCount(0)
    } finally {
      await phone.close()
    }
  })
})
