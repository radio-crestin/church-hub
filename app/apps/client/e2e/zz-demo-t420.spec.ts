import { writeFileSync } from 'node:fs'
import { type APIRequestContext, test } from '@playwright/test'

import { connectYouTube } from './helpers/connect-youtube'
import { ExtraServer } from './helpers/extra-server'
import { startMockObs } from './helpers/mock-obs-websocket'
import { startMockYouTubeApi } from './helpers/mock-youtube-api'

const OUT = `${process.env.DEMO_OUT}`
const WHEN = `${process.env.DEMO_WHEN}`
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let api: APIRequestContext
type V = { verse: number; text: string }

test('demo', async ({ browser }) => {
  test.setTimeout(400_000)
  const youtube = await startMockYouTubeApi()
  const obs = await startMockObs()
  const server = new ExtraServer()
  await server.start({ YOUTUBE_API_ORIGIN: youtube.origin })
  api = await server.adminRequest()
  await server.skipOnboarding(api)
  await connectYouTube(api, {
    accessToken: 'a',
    refreshToken: 'b',
    expiresAt: Date.now() + 86400_000,
    channelName: 'Biserica Exemplu',
  })
  await api.put('/api/livestream/youtube/config', {
    data: { titleTemplate: 'Serviciu divin', description: 'Biserica Exemplu' },
  })
  await api.put('/api/livestream/obs/config', {
    data: { host: '127.0.0.1', port: obs.port, password: '' },
  })
  await api.post('/api/livestream/obs/connect')

  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
    locale: 'en-US',
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: `${OUT}/rec/raw`, size: { width: 1920, height: 1080 } },
  })
  const page = await context.newPage()
  await page.goto('/settings/livestream/youtube')
  const section = page.getByTestId('youtube-settings-details')
  await section.scrollIntoViewIfNeeded()
  const boxes = section.getByRole('checkbox')
  await boxes.first().scrollIntoViewIfNeeded()
  await page.mouse.move(1200, 700)
  await page.mouse.wheel(0, 500)
  await wait(2500)
  await page.screenshot({ path: `${OUT}/${WHEN}-settings.png` })
  for (const i of [1, 3]) {
    const b = (await boxes.nth(i).boundingBox())!
    await page.mouse.move(b.x + 8, b.y + 8, { steps: 25 })
    await wait(500)
    await boxes.nth(i).click()
    await wait(1200)
  }
  await page.screenshot({ path: `${OUT}/${WHEN}-chosen.png` })
  await context.close()
  await page.video()?.saveAs(`${OUT}/rec/${WHEN}-settings.mp4`)

  for (const [name, colorScheme, width, height] of [
    ['light', 'light', 1280, 800], ['dark', 'dark', 1280, 800],
    ['phone-light', 'light', 390, 844], ['phone-dark', 'dark', 390, 844],
  ] as const) {
    const shots = await browser.newContext({ baseURL: server.baseURL, storageState: await api.storageState(), colorScheme, viewport: { width, height } })
    const p = await shots.newPage()
    await p.route('**/api/settings/app_settings/theme', (route) => route.fulfill({ json: { data: { key: 'theme', value: colorScheme } } }))
    if (name === 'light') await api.post('/api/settings/app_settings', { data: { key: 'language', value: 'en' } })
    await p.goto('/settings/livestream/youtube')
    const group = p.getByTestId('youtube-settings-details').getByRole('group').last()
    await group.waitFor()
    await group.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await wait(1200)
    await p.screenshot({ path: `${OUT}/shot-${name}.png` })
    await shots.close()
    if (name === 'light') await api.post('/api/settings/app_settings', { data: { key: 'language', value: 'ro' } })
  }
  const translations = (await (await api.get('/api/bible/translations')).json())
    .data as { id: number; abbreviation: string }[]
  const tr =
    translations.find((t) => /VDC/i.test(t.abbreviation)) ?? translations[0]
  const books = (await (await api.get(`/api/bible/books/${tr.id}`)).json())
    .data as { id: number; bookCode: string; bookName: string }[]
  const show = async (code: string, chapter: number, n: number) => {
    const book = books.find((b) => b.bookCode === code)!
    const verses = (
      await (await api.get(`/api/bible/verses/${book.id}/${chapter}`)).json()
    ).data as (V & { id: number })[]
    const v = verses.find((x) => x.verse === n)!
    await api.post('/api/presentation/temporary-bible', {
      data: {
        verseId: v.id,
        reference: `${book.bookName} ${chapter}:${n} - ${tr.abbreviation}`,
        text: v.text,
        translationAbbreviation: tr.abbreviation,
        bookName: book.bookName,
        translationId: tr.id,
        bookId: book.id,
        bookCode: code,
        chapter,
        currentVerseIndex: n - 1,
      },
    })
  }
  const songs = (await (await api.get('/api/songs?limit=2')).json()).data
    .songs as { id: number }[]
  const song = (i: number) =>
    api.post('/api/presentation/temporary-song', {
      data: { songId: songs[i].id },
    })
  await song(0)
  await api.post('/api/livestream/obs/stream/start')
  for (const step of [
    () => show('JHN', 3, 16),
    () => song(1),
    () => show('PSA', 23, 1),
    () => show('JHN', 3, 16),
    () => show('ROM', 8, 28),
    () => show('PSA', 23, 1),
  ]) {
    await wait(10_600)
    await step()
  }
  await wait(10_600)
  await api.post('/api/livestream/obs/stream/stop')
  const description = (
    youtube.bodiesOf('PUT', '/youtube/v3/videos').at(-1)?.snippet as {
      description: string
    }
  ).description
  writeFileSync(`${OUT}/${WHEN}-description.txt`, description)
  await api.dispose()
  await server.dispose()
  await obs.close()
  await youtube.close()
})
