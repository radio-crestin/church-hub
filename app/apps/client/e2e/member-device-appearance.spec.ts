import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { lanBaseUrl } from './helpers/lan-address'
import { selectOption } from './helpers/select-option'

/**
 * A member's phone (Worship team, joined on the church Wi-Fi) asks only for
 * what it may read: no refusals on start or on its pages. Its language and
 * theme are its own, picked in the account menu and kept on the phone; the
 * church's stay as the admin set them.
 */

interface ListedUser {
  id: number
  token: string
  permissions: string[]
}

const PHONE = { width: 390, height: 844 }
/** The Songs tab's label, which says the language the phone shows. */
const SONGS = { en: 'Songs', ro: 'Cântări' } as const

async function worshipTeamToken(request: APIRequestContext): Promise<string> {
  const local = (await (await request.get('/api/auth/local-users')).json())
    .data as { id: number; isDefaultAccount: boolean }[]
  const users = (await (await request.get('/api/users')).json())
    .data as ListedUser[]
  const worshipTeam = users.find(
    (user) =>
      local.some((entry) => entry.id === user.id && entry.isDefaultAccount) &&
      user.permissions.includes('programs.view'),
  )
  expect(worshipTeam, 'the Worship team account').toBeTruthy()
  return (worshipTeam as ListedUser).token
}

async function churchSetting(request: APIRequestContext, key: string) {
  const res = await request.get(`/api/settings/app_settings/${key}`)
  return ((await res.json()).data?.value as string | undefined) ?? null
}

async function openAccountMenu(page: Page) {
  await page.getByTestId('phone-menu-button').click()
  await page.getByRole('button', { name: /^(Account|Cont)$/ }).click()
  await expect(page.getByTestId('device-appearance')).toBeVisible()
}

test("a Worship team phone keeps its own language and theme and asks for nothing it may not read; the church computer keeps the church's", async ({
  browser,
  request,
  page,
}) => {
  await test.step('a Worship team phone asks for nothing it may not read, and keeps its own language and theme', async () => {
    const token = await worshipTeamToken(request)
    const churchLanguage = await churchSetting(request, 'language')
    const churchTheme = await churchSetting(request, 'theme')
    const language = churchLanguage === 'en' ? 'ro' : 'en'
    const theme = churchTheme === 'light' ? 'dark' : 'light'

    const phone = await browser.newContext({
      storageState: { cookies: [], origins: [] },
      viewport: PHONE,
      isMobile: true,
      hasTouch: true,
    })
    const page = await phone.newPage()
    const refused: string[] = []
    page.on('response', (response) => {
      const ours = response.url().startsWith(lanBaseUrl())
      if (ours && response.status() === 403) refused.push(response.url())
    })
    try {
      await page.goto(
        `${lanBaseUrl()}/api/auth/user/${encodeURIComponent(token)}`,
      )
      await page.getByRole('button', { name: /Sign in/ }).click()
      for (const path of ['/songs', '/bible', '/schedules']) {
        await page.goto(`${lanBaseUrl()}${path}`)
        await expect(page.getByTestId('mobile-tab-bar')).toBeVisible()
        await page.waitForLoadState('networkidle')
      }

      await openAccountMenu(page)
      await selectOption(page.getByTestId('device-language'), language)
      await selectOption(page.getByTestId('device-theme'), theme)
      await expect(page.locator('html')).toHaveClass(
        new RegExp(`\\b${theme}\\b`),
      )
      await expect(page.getByTestId('mobile-tab-songs')).toHaveText(
        SONGS[language],
      )

      await page.reload()
      await expect(page.getByTestId('mobile-tab-bar')).toBeVisible()
      await expect(page.locator('html')).toHaveClass(
        new RegExp(`\\b${theme}\\b`),
      )
      await expect(page.getByTestId('mobile-tab-songs')).toHaveText(
        SONGS[language],
      )
      await openAccountMenu(page)
      await expect(page.getByTestId('device-language')).toHaveAttribute(
        'data-value',
        language,
      )
      await expect(page.getByTestId('device-theme')).toHaveAttribute(
        'data-value',
        theme,
      )
      await page.waitForLoadState('networkidle')

      expect(refused).toEqual([])
      expect(await churchSetting(request, 'language')).toBe(churchLanguage)
      expect(await churchSetting(request, 'theme')).toBe(churchTheme)
    } finally {
      await phone.close()
    }
  })
  await test.step('the church computer keeps the church’s language and theme, with no device picker', async () => {
    await page.goto('/settings/appearance')
    await page.getByRole('button', { name: /^(Account|Cont)$/ }).click()
    await expect(page.getByRole('menu')).toBeVisible()
    await expect(page.getByTestId('device-appearance')).toHaveCount(0)
  })
})
