import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFakeAudioServer } from './helpers/fake-audio'

/**
 * Each page has its own permission, and holding it opens the page and its
 * controls: Music (`music.use`) and Livestream (`livestream.use`) no longer
 * open for settings.view, in the menu or by their address. Whoever may open
 * Music controls the church computer's music from the page's own socket,
 * signed in with the session cookie. Livestream's links to its setup show
 * only to whoever may open the settings. A screen of this computer, with no
 * session, still reads what it shows.
 *
 * The default `page` and `request` are the super admin's.
 */

const createdUsers: number[] = []

/** A page signed in as a new user holding exactly these permissions. */
async function pageAs(
  browser: Browser,
  page: Page,
  request: APIRequestContext,
  permissions: string[],
): Promise<Page> {
  const created = await request.post('/api/users', {
    data: { name: `E2E pages ${Date.now()}`, permissions },
  })
  expect(created.ok()).toBe(true)
  const { data } = await created.json()
  createdUsers.push(data.user.id)
  const state = await page.context().storageState()
  const context = await browser.newContext({
    storageState: {
      ...state,
      cookies: state.cookies.map((cookie) =>
        cookie.name === 'user_auth' ? { ...cookie, value: data.token } : cookie,
      ),
    },
  })
  const userPage = await context.newPage()
  await setAppLanguage(userPage, 'en')
  return userPage
}

/**
 * Sets the music's volume over a socket opened by the page (its session
 * cookie signs it in): what came back, the new volume or a refusal.
 */
function setVolumeFrom(page: Page, level: number) {
  return page.evaluate(
    (volume) =>
      new Promise<string>((resolve) => {
        const socket = new WebSocket(
          `${location.origin.replace(/^http/, 'ws')}/ws`,
        )
        const done = (result: string) => {
          socket.close()
          resolve(result)
        }
        setTimeout(() => done('nothing'), 10_000)
        socket.onopen = () =>
          socket.send(
            JSON.stringify({
              type: 'music_volume',
              payload: { level: volume },
            }),
          )
        socket.onmessage = (event) => {
          const message = JSON.parse(String(event.data))
          if (message.type === 'command_refused') done('refused')
          if (
            message.type === 'music_state' &&
            message.payload.volume === volume
          ) {
            done('set')
          }
        }
      }),
    level,
  )
}

/** The music's volume now, as the page's socket hears it on opening. */
function volumeFrom(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const socket = new WebSocket(
          `${location.origin.replace(/^http/, 'ws')}/ws`,
        )
        socket.onmessage = (event) => {
          const message = JSON.parse(String(event.data))
          if (message.type !== 'music_state') return
          socket.close()
          resolve(message.payload.volume)
        }
      }),
  )
}

test.describe('A permission per page', () => {
  let stopFakeAudio: (() => void) | undefined

  // The player takes commands once it has an audio server.
  test.beforeAll(async () => {
    stopFakeAudio = await startFakeAudioServer()
  })

  test.beforeEach(async ({ page }) => {
    await page.goto('/songs')
  })

  test.afterAll(async ({ request }) => {
    for (const id of createdUsers) await request.delete(`/api/users/${id}`)
    stopFakeAudio?.()
  })

  test("each page opens with its own permission only, Livestream reads only what it may, and a screen with no session still shows what's live", async ({
    browser,
    page,
    request,
  }) => {
    await test.step('settings.view no longer opens Music or Livestream', async () => {
      const user = await pageAs(browser, page, request, [
        'songs.view',
        'settings.view',
      ])
      await user.goto('/songs')
      await expect(user.getByTestId('sidebar-link-songs')).toBeVisible()
      for (const id of ['music', 'livestream', 'live_translation', 'mixing']) {
        await expect(user.getByTestId(`sidebar-link-${id}`)).toHaveCount(0)
      }
      // Their address leads elsewhere.
      for (const path of ['/music', '/livestream']) {
        await user.goto(path)
        await expect(user).toHaveURL(/\/songs/)
      }
      const before = await volumeFrom(page)
      expect(await setVolumeFrom(user, before === 17 ? 18 : 17)).toBe('refused')
      await user.context().close()
    })
    await test.step('music.use and livestream.use open their pages and the music', async () => {
      const user = await pageAs(browser, page, request, [
        'songs.view',
        'music.use',
        'livestream.use',
      ])
      await user.goto('/songs')
      await expect(user.getByTestId('sidebar-link-music')).toBeVisible()
      await expect(user.getByTestId('sidebar-link-livestream')).toBeVisible()
      await expect(user.getByTestId('sidebar-link-mixing')).toHaveCount(0)

      await user.getByTestId('sidebar-link-music').click()
      await expect(user).toHaveURL(/\/music/)
      await expect(user.getByTestId('music-new-playlist')).toBeVisible()
      await expect(user.getByText('Access denied')).toHaveCount(0)
      // Choosing the folders it reads stays with the settings.
      await expect(
        user.getByRole('button', { name: 'Add folder' }),
      ).toHaveCount(0)

      const before = await volumeFrom(page)
      const level = before === 45 ? 46 : 45
      try {
        expect(await setVolumeFrom(user, level)).toBe('set')
      } finally {
        expect(await setVolumeFrom(page, before)).toBe('set')
      }

      await user.goto('/livestream')
      await expect(
        user.getByRole('heading', { name: 'Livestream', exact: true }),
      ).toBeVisible()
      await expect(user.getByText('Access denied')).toHaveCount(0)
      // Its setup lives in the settings, which this user can't open.
      await expect(user.getByTestId('livestream-obs-settings')).toHaveCount(0)
      await user.context().close()
    })
    await test.step("Livestream's warm-up skips the setup the user can't read", async () => {
      const user = await pageAs(browser, page, request, [
        'songs.view',
        'livestream.use',
      ])
      // The broadcast and OBS's scenes are refused without settings.view.
      const refusedReads: string[] = []
      user.on('request', (sent) => {
        if (
          /\/api\/livestream\/(obs\/scenes|youtube\/broadcast)/.test(sent.url())
        )
          refusedReads.push(sent.url())
      })
      // The idle warm-up, then the page's own loader.
      const warmed = user.waitForRequest(/\/api\/livestream\/source\/config/)
      await user.goto('/songs')
      await warmed
      await user.goto('/livestream')
      await expect(
        user.getByRole('heading', { name: 'Livestream', exact: true }),
      ).toBeVisible()
      expect(refusedReads).toEqual([])
      await user.context().close()
    })
    await test.step("a screen of this computer, with no session, still shows what's live", async () => {
      const lyric = `E2E screen without a session ${Date.now()}`
      const song = await request.post('/api/songs', {
        data: { title: lyric, slides: [{ content: lyric, sortOrder: 0 }] },
      })
      expect(song.status()).toBe(201)
      const songId = (await song.json()).data.id as number
      const screen = await request.post('/api/screens', {
        data: { name: `E2E no session ${Date.now()}`, type: 'primary' },
      })
      expect(screen.ok()).toBe(true)
      const screenId = (await screen.json()).data.id as number
      const projector = await browser.newContext({
        storageState: { cookies: [], origins: [] },
      })
      try {
        const view = await projector.newPage()
        await view.goto(`/screen/${screenId}`)
        await request.post('/api/presentation/temporary-song', {
          data: { songId },
        })
        await expect(
          view.getByText(lyric).filter({ visible: true }),
        ).toHaveCount(1, { timeout: 10_000 })
      } finally {
        await projector.close()
        await request.post('/api/presentation/clear-temporary')
        await request.delete(`/api/screens/${screenId}`)
        await request.delete(`/api/songs/${songId}`)
      }
    })
  })
})
