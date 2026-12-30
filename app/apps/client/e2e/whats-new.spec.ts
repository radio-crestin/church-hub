import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  type Route,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { routeHubReleases } from './helpers/hub-releases'
import { lanBaseUrl } from './helpers/lan-address'
import { rawRequest } from './helpers/raw-request'
import { renderWrittenNotes } from '../src/features/release-notes/service/writtenNotesBlock'
import type { WrittenNotes } from '../src/features/release-notes/types'
import writtenNotes from '../src/features/release-notes/written-notes.json' with {
  type: 'json',
}

/**
 * The first start after an update shows what's new in the version (CH-388):
 * its highlights and the video about them, in the app's language, from the
 * hub's copy of its release (stood in by a route and a file server). It
 * opens only on a start with nothing on air, once, and again from Settings
 * › About. Without internet the build's own list still shows, and the
 * video is asked for only when it is played.
 */

const SOON = { timeout: 15_000 }
const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url))
const VIDEO = readFileSync(join(FIXTURES, 'background-loop.webm'))
const PICTURE = readFileSync(join(FIXTURES, 'background-still.jpg'))

const RELEASED: WrittenNotes = {
  en: {
    highlights: [
      { title: 'Songs by number', text: 'Type a number to find its song.' },
      { title: 'A quieter page', text: 'Hide what you do not use.' },
    ],
    videoSeconds: 72,
    features: ['Type a number to find its song.'],
    bugFixes: [],
  },
  ro: {
    highlights: [
      { title: 'Cântări după număr', text: 'Scrii numărul și o găsești.' },
      { title: 'O pagină mai simplă', text: 'Ascunzi ce nu folosești.' },
    ],
    videoSeconds: 75,
    features: ['Scrii numărul și găsești cântarea.'],
    bugFixes: [],
  },
}

/** The newest version whose list and video came with this build. */
const [bundledVersion, bundledNotes] = Object.entries(
  writtenNotes as Record<string, WrittenNotes>,
).find(([, { en }]) => en.highlights && en.videoSeconds)!

/** The version of this window's own build, which Settings › About opens. */
const { version: ownVersion } = JSON.parse(
  readFileSync(
    new URL('../../../tauri/tauri.conf.json', import.meta.url),
    'utf8',
  ),
) as { version: string }

/** The hub's downloads. */
const downloads = new FakeS3()
const server = new ExtraServer(600)
let api: APIRequestContext

/** The church computer starts Church Hub, at this version, on the internet or not. */
async function startVersion(version: string, { online = true } = {}) {
  await api?.dispose()
  await server.stop()
  await server.start({
    APP_VERSION: version,
    CHURCH_HUB_RELEASE_DOWNLOADS_URL: online
      ? `${downloads.endpoint}/releases`
      : 'http://127.0.0.1:9',
    CHURCH_HUB_BACKEND_URL: downloads.endpoint,
  })
  api = await server.adminRequest({ showsUpdate: true })
  // Answered: the cloud's sign-in, which comes first, has its own spec.
  await api.delete('/api/after-update/cloud-backup')
  for (const language of ['en', 'ro']) {
    const file = `/releases/v${version}/whats-new-${language}`
    downloads.objects.set(`${file}.mp4`, VIDEO)
    downloads.objects.set(`${file}.jpg`, PICTURE)
  }
}

interface OpenOptions {
  language?: 'en' | 'ro'
  viewport?: { width: number; height: number }
  /** The versions' notes on the hub; null when it can't be reached. */
  released?: WrittenNotes | null
}

async function openApp(
  browser: Browser,
  {
    language = 'en',
    viewport = { width: 1280, height: 800 },
    released = RELEASED,
  }: OpenOptions = {},
) {
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
    viewport,
  })
  const page = await context.newPage()
  await routeHubReleases(
    page,
    released &&
      ['9.1.0', ...Object.keys(writtenNotes)].map((version) => ({
        tag: `v${version}`,
        notes: renderWrittenNotes(released).join('\n'),
        prerelease: true,
      })),
  )
  await setAppLanguage(page, language)
  await page.goto('/settings/about')
  await expect(page.locator('main').first()).toBeVisible(SOON)
  return page
}

const whatsNew = (page: Page) => page.getByTestId('whats-new')

/** The app asked and had its answer: what isn't shown now won't come by itself. */
async function expectNoWindow(page: Page) {
  await page.reload()
  await page.waitForResponse((r) => r.url().endsWith('/api/after-update'))
  await expect(page.locator('main').first()).toBeVisible(SOON)
  await page.waitForLoadState('networkidle')
  await expect(whatsNew(page)).toHaveCount(0)
}

async function present() {
  const song = await api.post('/api/songs', {
    data: {
      title: `E2E What's new ${Date.now()}`,
      slides: [{ content: '<p>Aleluia</p>', sortOrder: 0 }],
    },
  })
  const { id } = (await song.json()).data
  const live = await api.post('/api/presentation/temporary-song', {
    data: { songId: id },
  })
  expect(live.ok()).toBe(true)
}

const videoRequests = () =>
  downloads.requests.filter((request) => request.endsWith('.mp4'))

test.describe
  .serial("What's new after an update", () => {
    test.setTimeout(120_000)

    test.beforeAll(async () => {
      await downloads.start()
      await startVersion('0.1.0')
    })

    test.afterAll(async () => {
      await api?.dispose()
      await server.dispose()
      await downloads.stop()
    })

    test('a new install has nothing new to show', async ({ browser }) => {
      const page = await openApp(browser)
      await expectNoWindow(page)
      await page.context().close()
    })

    test('without internet the build’s own list shows, in the language of the app, and the video waits for it', async ({
      browser,
    }) => {
      await startVersion(bundledVersion, { online: false })
      const page = await openApp(browser, {
        language: 'ro',
        viewport: { width: 390, height: 844 },
        released: null,
      })
      const window = whatsNew(page)
      await expect(window).toContainText(
        `Noutăți în Church Hub ${bundledVersion}`,
        SOON,
      )
      const highlights = bundledNotes.ro.highlights ?? []
      await expect(window.getByRole('listitem')).toHaveCount(highlights.length)
      await expect(window).toContainText(highlights[0]?.title ?? '')
      const offline = window.getByTestId('whats-new-video-problem')
      await expect(offline).toContainText('Ai nevoie de internet', SOON)
      const box = await window.boundingBox()
      expect(box).toEqual({ x: 0, y: 0, width: 390, height: 844 })
      // The list starts under the video, however little room there is.
      const video = await offline.boundingBox()
      const first = await window.getByRole('listitem').first().boundingBox()
      expect(first!.y).toBeGreaterThanOrEqual(video!.y + video!.height)

      await page.route('**/whats-new-ro.jpg', (route) =>
        route.fulfill({ body: PICTURE, contentType: 'image/jpeg' }),
      )
      await offline.getByRole('button', { name: 'Încearcă din nou' }).click()
      await expect(window.getByTestId('whats-new-play')).toBeVisible()
      await page.context().close()
    })

    test('the first start after an update waits for a start with nothing on air', async ({
      browser,
    }) => {
      await startVersion('9.1.0')
      await present()
      const page = await openApp(browser)
      await expectNoWindow(page)
      // A pause between two songs is still the service.
      await api.post('/api/presentation/stop')
      await page.waitForResponse((r) => r.url().endsWith('/api/after-update'))
      await expect(whatsNew(page)).toHaveCount(0)

      await page.reload()
      await expect(whatsNew(page)).toBeVisible(SOON)
      await present()
      await expect(whatsNew(page)).toHaveCount(0)
      await api.post('/api/presentation/stop')
      await page.context().close()
    })

    test('it shows the changes, the way to the full notes and the video, which loads only when played', async ({
      browser,
    }) => {
      const page = await openApp(browser)
      const window = whatsNew(page)
      await expect(window).toBeVisible(SOON)
      await expect(
        window.getByRole('heading', { name: "What's new in Church Hub 9.1.0" }),
      ).toBeVisible()
      await expect(window.getByRole('listitem')).toHaveText(
        RELEASED.en.highlights!.map(({ title, text }) => title + text),
      )
      await expect(window.getByTestId('whats-new-full-notes')).toHaveAttribute(
        'href',
        '/settings/about#release-notes',
      )

      const play = window.getByRole('button', { name: 'Watch the video, 1:12' })
      await expect(window.locator('img')).toHaveJSProperty('complete', true)
      await page.waitForLoadState('networkidle')
      expect(videoRequests()).toEqual([])
      await play.click()
      const video = window.getByTestId('whats-new-video')
      await expect
        .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
        .toBeGreaterThan(0)
      expect(new Set(videoRequests())).toEqual(
        new Set(['GET /releases/v9.1.0/whats-new-en.mp4']),
      )

      await window.getByRole('button', { name: 'Got it' }).click()
      await expect(window).toHaveCount(0)
      await expectNoWindow(page)
      await page.context().close()

      await startVersion('9.1.0')
      const later = await openApp(browser)
      await expectNoWindow(later)
      // Settings › About has it, for the version that runs in this window.
      await later.getByRole('button', { name: "See what's new" }).click()
      await expect(whatsNew(later)).toContainText('Songs by number')
      await later.keyboard.press('Escape')
      await expect(whatsNew(later)).toHaveCount(0)
      await later.context().close()
    })

    test('a video not on the hub yet, or refused by it, is not blamed on the internet, and plays once it is there', async ({
      browser,
    }) => {
      const video = `/releases/v${ownVersion}/whats-new-en.mp4`
      const picture = `/releases/v${ownVersion}/whats-new-en.jpg`
      downloads.objects.delete(video)
      downloads.objects.delete(picture)
      const page = await openApp(browser)
      await page.getByRole('button', { name: "See what's new" }).click()
      const window = whatsNew(page)
      const problem = window.getByTestId('whats-new-video-problem')
      await expect(problem).toContainText("isn't available yet", SOON)
      await expect(problem).not.toContainText('internet')
      await expect(window.getByRole('listitem')).toHaveCount(2)

      // The hub is reached and answers with an error.
      const failing = (route: Route) => route.fulfill({ status: 502 })
      await page.route('**/api/whats-new/**', failing)
      const tryAgain = problem.getByRole('button', { name: 'Try again' })
      await tryAgain.click()
      await expect(problem).toContainText("couldn't be loaded")
      await page.unroute('**/api/whats-new/**', failing)

      // The video alone is enough: its picture may be missing.
      downloads.objects.set(video, VIDEO)
      await tryAgain.click()
      await window.getByTestId('whats-new-play').click()
      await expect
        .poll(() =>
          window
            .getByTestId('whats-new-video')
            .evaluate((v: HTMLVideoElement) => v.currentTime),
        )
        .toBeGreaterThan(0)
      downloads.objects.set(picture, PICTURE)
      await page.context().close()
    })

    test('the release files reach only who is signed in, in parts too, and nothing else does', async () => {
      const path = '/api/whats-new/9.1.0/whats-new-ro.mp4'
      const part = await rawRequest(server.baseURL, path, {
        headers: { Range: 'bytes=0-99', Cookie: await cookie() },
      })
      expect(part.status).toBe(206)
      expect(part.headers['content-type']).toBe('video/mp4')
      expect(part.headers['content-range']).toBe(`bytes 0-99/${VIDEO.length}`)

      const whole = await api.get(path)
      expect(Buffer.compare(await whole.body(), VIDEO)).toBe(0)
      // Someone on the church network, not signed in.
      expect((await rawRequest(lanBaseUrl(), path)).status).toBe(401)
      for (const other of [
        '9.1.0/latest.json',
        '9.1.0/whats-new-fr.mp4',
        '..%2f9.1.0/whats-new-en.mp4',
        '8.8.8/whats-new-en.mp4',
      ]) {
        const refused = await api.get(`/api/whats-new/${other}`)
        expect(refused.status(), other).toBe(404)
      }
    })
  })

const cookie = async () =>
  (await api.storageState()).cookies
    .map(({ name, value }) => `${name}=${value}`)
    .join('; ')
