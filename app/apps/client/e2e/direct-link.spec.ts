import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { LAN_HOST, lanBaseUrl } from './helpers/lan-address'
import { appOpened } from './helpers/lan-device'
import { largePhoto } from './helpers/large-media'
import { createUser, loginToken } from './helpers/mixing-user'
import { openTraffic } from './helpers/open-traffic'

/**
 * Church Hub opened on another device at the computer's own address
 * (`http://<computer>:3000`): the page goes on through the encrypted direct
 * link (CH-443). Whoever was signed in still is, a sign-in, a live change
 * and a large upload all go through it, and nothing the network could read
 * does. `request` is the super admin on the church computer.
 */

const PASSWORD = 'e2e-agents-123'
const EVERYTHING = [
  'songs.view',
  'displays.view',
  'displays.edit',
  'control_room.view',
  'control_room.control',
  'mixing.view',
  'mixing.control',
]

/** A browser on another device, nobody signed in. */
async function otherDevice(browser: Browser) {
  const device = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const page = await device.newPage()
  await setAppLanguage(page, 'en')
  return { device, page, crossed: openTraffic(page) }
}

/** The account the page is signed in as, asked as the app asks. */
const signedInAs = (page: Page) =>
  page.evaluate(async () => {
    const { data } = await (await fetch('/api/auth/me')).json()
    return (data as { id: number } | null)?.id ?? null
  })

/** A status the page gets for a request it makes as the app does. */
const statusOf = (page: Page, path: string) =>
  page.evaluate(async (path) => (await fetch(path)).status, path)

/** A line of the slide drawn on the page. */
const shown = (page: Page, words: string) =>
  page.locator('[data-line]', { hasText: words })

async function presentSong(request: APIRequestContext, words: string) {
  const song = await request.post('/api/songs', {
    data: {
      title: `Direct link ${Date.now()}`,
      slides: [{ content: words, sortOrder: 0 }],
    },
  })
  const songId = (await song.json()).data.id as number
  await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
  return songId
}

test('a browser signed in before the update stays signed in, and everything it does goes through the encrypted link', async ({
  browser,
  request,
  baseURL,
}) => {
  const userId = await createUser(request, EVERYTHING)
  const token = await loginToken(baseURL as string, userId)
  const { device, page, crossed } = await otherDevice(browser)
  await device.addCookies([
    { name: 'user_auth', value: token, domain: LAN_HOST, path: '/' },
  ])
  let songId = 0
  try {
    await page.goto(`${lanBaseUrl()}/present`)
    await appOpened(page)
    await expect.poll(() => signedInAs(page)).toBe(userId)
    // The sign-in that crossed the network all along is let go of.
    expect(await device.cookies()).toEqual([])

    await test.step('a slide put up on the computer shows at once', async () => {
      const words = `Live words ${Date.now()}`
      songId = await presentSong(request, words)
      await expect(shown(page, words)).toBeVisible()
    })

    await test.step('a large upload arrives whole', async () => {
      const photo = largePhoto(6)
      const saved = await page.evaluate(async (content) => {
        const response = await fetch('/api/media/backgrounds?name=large.jpg', {
          method: 'POST',
          headers: { 'Content-Type': 'image/jpeg' },
          body: Uint8Array.from(atob(content), (c) => c.charCodeAt(0)),
        })
        return (await response.json()) as { data: { id: string } }
      }, photo.toString('base64'))
      const address = `/api/media/backgrounds/${saved.data.id}`
      const kept = await (await request.get(address)).body()
      await request.delete(address)
      expect(kept.equals(photo)).toBe(true)
    })

    await test.step('and reloaded it is still signed in', async () => {
      await page.reload()
      await appOpened(page)
      await expect.poll(() => signedInAs(page)).toBe(userId)
    })
    expect(crossed).toEqual([])
  } finally {
    await device.close()
    await request.post('/api/presentation/clear-temporary')
    if (songId) await request.delete(`/api/songs/${songId}`)
    await request.delete(`/api/users/${userId}`)
  }
})

test('a browser that opens several tabs at once stays signed in on each', async ({
  browser,
  request,
  baseURL,
}) => {
  const userId = await createUser(request, EVERYTHING)
  const token = await loginToken(baseURL as string, userId)
  const { device, page } = await otherDevice(browser)
  await device.addCookies([
    { name: 'user_auth', value: token, domain: LAN_HOST, path: '/' },
  ])
  try {
    const tabs = [page, await device.newPage(), await device.newPage()]
    // One sign-in kept from before the update, for all of them to bring.
    await Promise.all(tabs.map((tab) => tab.goto(`${lanBaseUrl()}/songs`)))
    for (const tab of tabs) {
      await appOpened(tab)
      await expect.poll(() => signedInAs(tab)).toBe(userId)
    }
  } finally {
    await device.close()
    await request.delete(`/api/users/${userId}`)
  }
})

test('a password typed on another device never crosses in the open; its sign-in opens no terminal, and signing out ends it', async ({
  browser,
  request,
}) => {
  const userId = await createUser(request, EVERYTHING)
  const { data: users } = await (await request.get('/api/users')).json()
  const { name } = (users as { id: number; name: string }[]).find(
    ({ id }) => id === userId,
  ) as { name: string }
  const { device, page, crossed } = await otherDevice(browser)
  const bodies: string[] = []
  page.on('request', (sent) => bodies.push(sent.postData() ?? ''))
  try {
    await page.goto(`${lanBaseUrl()}/present`)
    await expect(page.getByRole('heading', { name: 'Welcome' })).toBeVisible()
    await page.getByRole('button', { name }).first().click()
    await page.locator('#login-password').fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { name: 'Welcome' })).toBeHidden()
    await expect.poll(() => signedInAs(page)).toBe(userId)
    expect(crossed).toEqual([])
    expect(bodies.join()).not.toContain(PASSWORD)

    // The page itself came unencrypted, so its sign-in never opens a terminal.
    expect(await statusOf(page, '/api/songs?limit=1')).toBe(200)
    expect(await statusOf(page, '/api/mixing/terminals')).toBe(403)

    await page.evaluate(() => fetch('/api/auth/logout', { method: 'POST' }))
    expect(await statusOf(page, '/api/songs?limit=1')).toBe(401)
  } finally {
    await device.close()
    await request.delete(`/api/users/${userId}`)
  }
})

test('OBS on another computer still shows a livestream screen at its old address; any other screen comes through the link', async ({
  browser,
  request,
}) => {
  const created = await request.post('/api/screens', {
    data: { name: `OBS ${Date.now()}`, type: 'livestream' },
  })
  const streamId = (await created.json()).data.id as number
  const { data: screens } = await (await request.get('/api/screens')).json()
  const hall = (screens as { id: number; type: string }[]).find(
    ({ type }) => type === 'primary',
  ) as { id: number }
  const first = `On the stream ${Date.now()}`
  const songId = await presentSong(request, first)
  const { device, page } = await otherDevice(browser)
  const link = await request.post('/api/screen-links', {
    data: { screenId: streamId },
  })
  expect(link.ok(), await link.text()).toBe(true)
  const { token } = (await link.json()).data as { token: string }
  try {
    // As it was typed into OBS, with a screen link's sign-in or without.
    const sent: string[] = []
    page.on('request', (asked) =>
      sent.push(asked.url(), asked.postData() ?? ''),
    )
    await page.goto(`${lanBaseUrl()}/screen/${streamId}#g=${token}`)
    await expect(shown(page, first)).toBeVisible()
    expect(sent.join()).not.toContain(token)
    await page.goto(`${lanBaseUrl()}/screen/${streamId}`)
    await expect(shown(page, first)).toBeVisible()
    await request.post('/api/presentation/clear-temporary')
    await expect(shown(page, first)).toBeHidden()
  } finally {
    await device.close()
  }

  const other = await otherDevice(browser)
  try {
    await other.page.goto(`${lanBaseUrl()}/screen/${hall.id}`)
    // Nobody is signed in on it: it asks, through the link.
    await appOpened(other.page)
    await expect.poll(() => signedInAs(other.page)).toBeNull()
    expect(other.crossed).toEqual([])
  } finally {
    await other.device.close()
    await request.delete(`/api/screens/${streamId}`)
    await request.delete(`/api/songs/${songId}`)
  }
})
