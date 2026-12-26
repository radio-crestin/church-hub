import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type APIRequestContext,
  type Browser,
  expect,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { fillHubBucket } from './helpers/hub-bucket'
import { RefusingProxy } from './helpers/refusing-proxy'
import { resurseCrestineFile } from './helpers/resurse-crestine-release'
import { SyncService } from './helpers/sync-service'
import { renderWrittenNotes } from '../src/features/release-notes/service/writtenNotesBlock'

/**
 * T-410: what the app downloads of its own releases (the update, the list
 * of versions, their notes, the "What's new" video, the song sources) comes
 * from the hub's own copies, here a real backend over a stand-in bucket.
 * GitHub can't be reached: every address of it, asked by the page or by the
 * app's server, is refused and kept. A version published for testing is
 * never offered.
 */

const HUB = 'https://hub.radiocrestin.ro'
const GITHUB = /(^|\.)github(usercontent)?\.com$/
const SOON = { timeout: 15_000 }
const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url))
const VIDEO = readFileSync(join(FIXTURES, 'background-loop.webm'))
const PICTURE = readFileSync(join(FIXTURES, 'background-still.jpg'))
const TAURI_CONFIG = JSON.parse(
  readFileSync(
    new URL('../../../tauri/tauri.conf.json', import.meta.url),
    'utf8',
  ),
)

const notesOf = (title: string) => {
  const inLanguage = {
    highlights: [{ title, text: 'It is faster.' }],
    videoSeconds: 5,
    features: [`${title}, in the notes.`],
    bugFixes: [],
  }
  return renderWrittenNotes({ en: inLanguage, ro: inLanguage }).join('\n')
}
const INSTALLER = 'Church.Hub_99.0.0_x64-setup.exe'

const s3 = new FakeS3()
const hub = new SyncService()
const network = new RefusingProxy()
const server = new ExtraServer(600)
let api: APIRequestContext
let songs: Buffer

test.describe.configure({ mode: 'serial' })
test.setTimeout(300_000)
test.use({ actionTimeout: 30_000 })

/** The church computer's app, at this version, on a network without GitHub. */
const start = (version: string) =>
  server.start({
    APP_VERSION: version,
    CHURCH_HUB_BACKEND_URL: hub.url,
    CHURCH_HUB_RELEASE_DOWNLOADS_URL: `${hub.url}/cdn/releases`,
    CHURCH_HUB_SONG_SOURCES_RELEASE_URL: `${hub.url}/cdn/releases/song-sources`,
    CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
    CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
    HTTPS_PROXY: network.url,
  })

test.beforeAll(async () => {
  test.setTimeout(300_000)
  songs = await resurseCrestineFile('from-the-hub', ['first line'])
  await Promise.all([s3.start(), network.start()])
  fillHubBucket(
    s3,
    'v99.0.0',
    [
      {
        tag: 'v99.1.0',
        prerelease: true,
        notes: notesOf('Only for testing'),
        files: { 'Church.Hub_99.1.0_x64-setup.exe': 'test installer' },
        updater: {
          'windows-x86_64': {
            file: 'Church.Hub_99.1.0_x64-setup.exe',
            signature: 'test',
          },
        },
      },
      {
        tag: 'v99.0.0',
        notes: notesOf('Songs by number'),
        files: {
          [INSTALLER]: 'the installer',
          'whats-new-en.mp4': VIDEO,
          'whats-new-en.jpg': PICTURE,
        },
        updater: {
          'windows-x86_64': { file: INSTALLER, signature: 'signed' },
        },
      },
    ],
    {
      'resurse-crestine.chsongs': songs,
      'resurse-crestine.chsongs.sha256': 'from-the-hub\n',
    },
  )
  await hub.start(s3.endpoint)
  // Updated to it from an older version, so it has something new to show.
  await start('98.0.0')
  await server.stop()
  await start('99.0.0')
  api = await server.adminRequest({ showsUpdate: true })
  // Answered: the cloud's sign-in, which comes first, has its own spec.
  await api.delete('/api/after-update/cloud-backup')
})

test.afterAll(async () => {
  await api?.dispose()
  await Promise.all([server.dispose(), hub.dispose()])
  await s3.stop()
  network.stop()
})

/** The app's page, the live hub answered by this one and GitHub by nothing. */
async function openApp(browser: Browser) {
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  const askedGithub: string[] = []
  await context.route(
    ({ hostname }) => GITHUB.test(hostname),
    (route) => {
      askedGithub.push(route.request().url())
      return route.abort('internetdisconnected')
    },
  )
  await context.route(`${HUB}/cdn/**`, async (route) =>
    route.fulfill({
      response: await route.fetch({
        url: route.request().url().replace(HUB, hub.url),
      }),
    }),
  )
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  return { page, askedGithub }
}

test('with GitHub unreachable, the app still has its update, versions, notes, video and songs', async ({
  browser,
}) => {
  const { page, askedGithub } = await openApp(browser)

  await test.step('the first start after the update shows "What\'s new": it plays the video and leads to the version\'s notes', async () => {
    await page.goto('/songs')
    const window = page.getByTestId('whats-new')
    await window.getByRole('button', { name: 'Watch the video, 0:05' }).click()
    const video = window.getByTestId('whats-new-video')
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), SOON)
      .toBeGreaterThan(0)
    await window.getByTestId('whats-new-full-notes').click()
    await expect(window).toHaveCount(0)
    await expect(page).toHaveURL(/\/settings\/about#release-notes$/)
    const notes = page.getByTestId('release-notes-section')
    await expect(notes).toBeInViewport()
    await expect(notes).toContainText('Songs by number, in the notes.', SOON)
    await expect(notes).not.toContainText('Only for testing')
  })

  await test.step('the updates page offers the Latest version with its notes, never the one for testing', async () => {
    await page.goto('/settings/updates')
    const panel = page.getByTestId('update-panel')
    await panel.getByTestId('update-check-now').click()
    await expect(panel.getByTestId('update-new-version')).toHaveText(
      'v99.0.0',
      SOON,
    )
    await expect(panel.getByTestId('update-version-notes')).toContainText(
      'Songs by number, in the notes.',
    )
    await expect(
      panel.getByRole('link', { name: 'Open the download page' }),
    ).toHaveAttribute('href', `${HUB}/en/#download`)
  })

  await test.step('the song file is read whole from the hub', async () => {
    const checksum = await api.get(
      '/api/song-sources/resurse-crestine/checksum',
    )
    expect((await checksum.json()).data.checksum).toBe('from-the-hub')
    const archive = await api.get('/api/song-sources/resurse-crestine/archive')
    expect(Buffer.from(await archive.body())).toEqual(songs)
  })

  expect(askedGithub).toEqual([])
  expect(network.asked.filter((host) => GITHUB.test(host))).toEqual([])
  await page.context().close()
})

test('the updater asks the hub first and GitHub only after it, and gets the Latest version whole', async () => {
  const [first, second] = TAURI_CONFIG.plugins.updater.endpoints
  expect(first).toBe(`${HUB}/cdn/releases/latest.json`)
  expect(new URL(second).hostname).toBe('github.com')

  const answer = await fetch(first.replace(HUB, hub.url))
  const { version, platforms } = await answer.json()
  expect(version).toBe('99.0.0')
  expect(Object.keys(platforms)).toEqual(['windows-x86_64'])
  const { url, signature } = platforms['windows-x86_64']
  expect(signature).toBe('signed')
  expect(url.startsWith(`${hub.url}/cdn/releases/files/`)).toBe(true)
  expect(await (await fetch(url)).text()).toBe('the installer')
})
