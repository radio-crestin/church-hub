import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { FakeWebPageApp } from './helpers/fake-web-page-app'
import { LAN_HOST, lanBaseUrl } from './helpers/lan-address'
import { appOpened } from './helpers/lan-device'
import { largePhoto } from './helpers/large-media'
import { createUser, loginToken } from './helpers/mixing-user'
import { openTraffic } from './helpers/open-traffic'
import {
  makeJpeg,
  startFrameFeed,
  startShare,
  stopShare,
} from './helpers/screenShare'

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

test('a livestream screen opened in a browser somebody is signed in on never sends their sign-in', async ({
  page: here,
  browser,
  request,
  baseURL,
}) => {
  const userId = await createUser(request, EVERYTHING)
  const token = await loginToken(baseURL as string, userId)
  const created = await request.post('/api/screens', {
    data: { name: `OBS ${Date.now()}`, type: 'livestream' },
  })
  const streamId = (await created.json()).data.id as number
  const words = `On the stream ${Date.now()}`
  const songId = await presentSong(request, words)
  await here.goto('/screen/0')
  const app = new FakeWebPageApp()
  app.picture = await makeJpeg(here, '#c01010')
  const { device, page } = await otherDevice(browser)
  await device.addCookies([
    { name: 'user_auth', value: token, domain: LAN_HOST, path: '/' },
  ])
  try {
    await page.goto(`${lanBaseUrl()}/songs`)
    await appOpened(page)
    await expect.poll(() => signedInAs(page)).toBe(userId)
    // Every sign-in this browser keeps, which its other tabs can read too.
    const kept = await page.evaluate(() => Object.values(localStorage))
    const signIns = kept.join().match(/\b(?:usr|pag)_[\w-]+/g) ?? []
    expect(signIns).not.toEqual([])

    const stream = await device.newPage()
    let sent = ''
    stream.on('request', (asked) => {
      sent += `${asked.url()} ${JSON.stringify(asked.headers())} ${asked.postData()}\n`
    })
    stream.on('websocket', (socket) => {
      sent += `${socket.url()}\n`
      socket.on('framesent', ({ payload }) => {
        sent += `${payload}\n`
      })
    })
    await stream.goto(`${lanBaseUrl()}/screen/${streamId}`)
    await expect(shown(stream, words)).toBeVisible()
    await app.link(baseURL as string)
    const opened = await request.post('/api/web-pages/open', {
      data: { address: 'camp.test/2027' },
    })
    const { id } = (await opened.json()).data as { id: string }
    await request.post(`/api/web-pages/${id}/show`, { data: {} })
    // Hidden until its first picture is drawn.
    await expect(stream.getByTestId('screen-share-view')).toBeVisible()
    const carrying = sent
      .split('\n')
      .filter((line) => signIns.some((signIn) => line.includes(signIn)))
      .map((line) => line.replace(/\b(usr|pag)_[\w-]+/g, '$1_…'))
    expect(carrying).toEqual([])
    // Whoever is signed in there still is.
    expect(await signedInAs(page)).toBe(userId)
  } finally {
    app.unlink()
    await device.close()
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/screens/${streamId}`)
    await request.delete(`/api/songs/${songId}`)
    await request.delete(`/api/users/${userId}`)
  }
})

test('another computer’s projector shows a shared screen and a web page inside the link: neither its picture nor its sign-in crosses outside', async ({
  page: here,
  browser,
  request,
  baseURL,
}) => {
  // A projector's: it presents nothing itself.
  const userId = await createUser(request, [
    'songs.view',
    'displays.view',
    'control_room.view',
  ])
  const token = await loginToken(baseURL as string, userId)
  const { data: screens } = await (await request.get('/api/screens')).json()
  const hall = (screens as { id: number; type: string }[]).find(
    ({ type }) => type === 'primary',
  ) as { id: number }
  await here.goto('/screen/0')
  const green = await makeJpeg(here, '#10c010')
  const red = await makeJpeg(here, '#c01010')
  const { device, page, crossed } = await otherDevice(browser)
  await device.addCookies([
    { name: 'user_auth', value: token, domain: LAN_HOST, path: '/' },
  ])
  const app = new FakeWebPageApp()
  app.picture = red
  const picture = page.getByTestId('screen-share-view').locator('canvas')
  /** The colour drawn: `green`, `red`, or null before the first picture. */
  const colour = () =>
    picture
      .evaluate(
        (canvas: HTMLCanvasElement) => {
          if (canvas.width !== 640) return null
          const at = canvas.getContext('2d')?.getImageData(320, 180, 1, 1).data
          return at && at[1] > at[0] ? 'green' : 'red'
        },
        undefined,
        { timeout: 1000 },
      )
      .catch(() => null)
  /** That picture is drawn, and nothing went outside the link for it. */
  const draws = (drawn: 'green' | 'red') =>
    expect
      .poll(async () => ({
        drawn: await colour(),
        crossed: [...new Set(crossed)],
      }))
      .toEqual({ drawn, crossed: [] })
  try {
    await page.goto(`${lanBaseUrl()}/screen/${hall.id}`)
    await appOpened(page)
    await expect.poll(() => signedInAs(page)).toBe(userId)

    await test.step('a shared screen, each new picture of it', async () => {
      const share = await startShare(request)
      const feed = startFrameFeed(request, share, green)
      await draws('green')
      feed.stop()
      const changed = startFrameFeed(request, share, red)
      await draws('red')
      changed.stop()
      await stopShare(request)
      await expect(picture).toHaveCount(0)
    })

    await test.step('a web page', async () => {
      await app.link(baseURL as string)
      const opened = await request.post('/api/web-pages/open', {
        data: { address: 'camp.test/2027' },
      })
      const { id } = (await opened.json()).data as { id: string }
      await request.post(`/api/web-pages/${id}/show`, { data: {} })
      await draws('red')
    })
  } finally {
    app.unlink()
    await stopShare(request)
    await device.close()
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/users/${userId}`)
  }
})

test('an upload begun while the link reconnects waits for it: it never goes outside', async ({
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
  // The link's own channel, to cut it as a Wi-Fi drop does.
  await page.addInitScript(() => {
    const create = RTCPeerConnection.prototype.createDataChannel
    RTCPeerConnection.prototype.createDataChannel = function (...args) {
      const channel = create.apply(this, args)
      Object.assign(window, { linkChannel: channel })
      return channel
    }
  })
  const name = `while-down-${Date.now()}.jpg`
  const media = async () =>
    (
      (await (await request.get('/api/media/backgrounds')).json()).data as {
        id: string
        name?: string
      }[]
    ).find((file) => file.name === name)
  const door = '**/api/direct-link'
  try {
    await page.goto(`${lanBaseUrl()}/gallery`)
    await appOpened(page)
    await expect(page.getByTestId('gallery-upload-button')).toBeVisible()
    let triedAgain = false
    await page.route(door, (route) => {
      triedAgain = true
      return route.abort()
    })
    await page.evaluate(() =>
      (
        window as unknown as { linkChannel: RTCDataChannel }
      ).linkChannel.close(),
    )
    await expect.poll(() => triedAgain).toBe(true)

    await page
      .getByTestId('gallery-upload-input')
      .setInputFiles({ name, mimeType: 'image/jpeg', buffer: largePhoto(1) })
    // Time is what is tested: long enough for a request to have gone out.
    await page.waitForTimeout(500)
    await page.unroute(door)
    await expect.poll(media).toBeTruthy()
    expect(crossed).toEqual([])
  } finally {
    await device.close()
    const file = await media()
    if (file) await request.delete(`/api/media/backgrounds/${file.id}`)
    await request.delete(`/api/users/${userId}`)
  }
})
