import { existsSync, readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * CH-408: abstract moving backgrounds for each church season. Only their
 * stills ship with the app; a video comes from the hub when a church chooses
 * it (stood in for by a server over the same files in the checkout, where
 * the public web app's build takes them from), is checked, and then plays
 * offline. One that can't come says so, and is tried again.
 */

const FILES = fileURLToPath(
  new URL('../../../assets/moving-backgrounds/', import.meta.url),
)
const URL_PATH = '/api/media/theme-backgrounds'
const PER_SEASON = { christmas: 3, easter: 3, pentecost: 3, harvest: 3, any: 4 }

interface Template {
  id: number
  bundledKey: string | null
  season: keyof typeof PER_SEASON | null
  layouts: Record<string, { background: { type: string; videoUrl?: string } }>
}

/** How the hub answers a video: whole, half and then nothing (until let go), other bytes, or not at all. */
let hub: 'whole' | 'half' | 'damaged' | 'gone' = 'whole'
let letGo: () => void = () => {}
let hubServer: Server

const pc = new ExtraServer()
let api: APIRequestContext
let context: BrowserContext
let templates: Template[]

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ browser }) => {
  hubServer = createServer((req, res) => {
    // `<name>-<hash>.mp4`, as the public web app's build names them.
    const name = req.url?.match(/^\/([a-z-]+)-[0-9a-f]{8}\.mp4$/)?.[1]
    const path = join(FILES, `${name}.mp4`)
    if (hub === 'gone' || !name || !existsSync(path)) {
      res.writeHead(404).end()
      return
    }
    const file = Buffer.from(readFileSync(path))
    if (hub === 'damaged') file[file.length >> 1]! ^= 1
    res.writeHead(200, { 'Content-Length': file.length })
    if (hub !== 'half') {
      res.end(file)
      return
    }
    res.write(file.subarray(0, file.length >> 1))
    letGo = () => res.end(file.subarray(file.length >> 1))
  })
  await new Promise<void>((resolve) =>
    hubServer.listen(0, '127.0.0.1', resolve),
  )
  const { port } = hubServer.address() as AddressInfo
  await pc.start({
    CHURCH_HUB_THEME_BACKGROUNDS_URL: `http://127.0.0.1:${port}`,
  })
  api = await pc.adminRequest()
  await api.post('/api/settings/app_settings', {
    data: { key: 'language', value: 'en' },
  })
  templates = (await (await api.get('/api/slide-templates')).json()).data
  context = await browser.newContext({
    baseURL: pc.baseURL,
    storageState: await api.storageState(),
    viewport: { width: 1280, height: 800 },
  })
})

test.afterAll(async () => {
  await context?.close()
  await api?.dispose()
  await pc.dispose()
  await new Promise((resolve) => hubServer?.close(resolve))
})

const themeOf = (name: string) =>
  templates.find(
    (one) => one.bundledKey === `moving_${name.replace('-', '_')}`,
  ) as Template

const stateOf = async (name: string) =>
  (
    (await (await api.get(URL_PATH)).json()).data as {
      name: string
      status: string
    }[]
  ).find((one) => one.name === name)?.status

const card = (page: Page, name: string) =>
  page.locator(`[data-template-id="${themeOf(name).id}"]`)

/** Whether the background video of a screen goes on. */
const plays = (display: Page) =>
  display
    .getByTestId('screen-background-video')
    .evaluate((video: HTMLVideoElement) =>
      video.error || video.paused ? 0 : video.currentTime,
    )

test('sixteen moving backgrounds are offered by church season, as stills until one is chosen', async () => {
  const moving = templates.filter((template) => template.season)
  const perSeason = Object.fromEntries(
    Object.keys(PER_SEASON).map((season) => [
      season,
      moving.filter((template) => template.season === season).length,
    ]),
  )
  expect(perSeason).toEqual(PER_SEASON)

  await test.step('each has its still in the app, and none of the videos', async () => {
    for (const template of moving) {
      const video = template.layouts.song?.background.videoUrl as string
      const still = await api.get(video.replace('.mp4', '.poster.jpg'))
      expect(still.status(), video).toBe(200)
      expect(still.headers()['content-type']).toBe('image/jpeg')
      expect((await still.body()).length, video).toBeLessThan(60_000)
    }
    const states = (await (await api.get(URL_PATH)).json()).data
    expect(states).toHaveLength(16)
    for (const state of states) expect(state.status).toBe('online')
  })

  await test.step('Themes lists them under their season, none downloaded by looking', async () => {
    const page = await context.newPage()
    await page.goto('/settings/themes')
    for (const [season, count] of Object.entries(PER_SEASON)) {
      const group = page.getByTestId(`template-group-${season}`)
      await group.scrollIntoViewIfNeeded()
      await expect(group.getByTestId('template-card')).toHaveCount(count)
      await expect(
        group.getByTestId('screen-background-video-still'),
      ).toHaveCount(count, { timeout: 30_000 })
    }
    const lights = card(page, 'golden-lights')
    await expect(lights.getByTestId('moving-background-status')).toHaveText(
      '3.1 MB',
    )
    expect(await stateOf('golden-lights')).toBe('online')
    await page.close()
  })
})

test('a chosen background shows its still while it downloads, then plays, offline too', async () => {
  const screen = await api.post('/api/screens', {
    data: { name: 'Projector', type: 'primary' },
  })
  const screenId = (await screen.json()).data.id as number
  const page = await context.newPage()
  await page.goto(`/settings/screens?screen=${screenId}`)
  const picker = page
    .locator(`[data-testid="screen-card"][data-screen-id="${screenId}"]`)
    .getByTestId('screen-theme-picker')
  await picker.click()
  const choices = page.getByTestId('screen-theme-picker-dialog')
  await expect(choices.getByTestId('template-group-christmas')).toBeVisible()

  hub = 'half'
  await choices
    .getByTestId(`template-choice-${themeOf('golden-lights').id}`)
    .click()
  await expect(choices).toBeHidden()

  await test.step('how far it is shows beside the chosen theme', async () => {
    await expect(picker.getByTestId('moving-background-status')).toHaveText(
      /Downloading (4|5)\d%/,
    )
  })

  const show = await api.post('/api/presentation/temporary-announcement', {
    data: { content: '<p>All is calm, all is bright</p>' },
  })
  expect(show.ok()).toBe(true)
  const display = await context.newPage()
  await display.goto(`/screen/${screenId}`)
  const video = display.getByTestId('screen-background-video')

  await test.step('the projector shows its still meanwhile', async () => {
    await expect(video).toHaveAttribute('poster', /golden-lights\.poster\.jpg$/)
    expect(await plays(display)).toBe(0)
  })

  await test.step('it plays by itself once it is here, and nothing more is said', async () => {
    hub = 'gone'
    letGo()
    await expect.poll(() => stateOf('golden-lights')).toBe('ready')
    await expect
      .poll(() => plays(display), { timeout: 20_000 })
      .toBeGreaterThan(0.2)
    await expect(picker.getByTestId('moving-background-status')).toBeHidden()
  })

  await test.step('with the internet gone it plays again, by ranges as WebKit asks', async () => {
    const part = await api.get(`${URL_PATH}/golden-lights.mp4`, {
      headers: { Range: 'bytes=0-1' },
    })
    expect(part.status()).toBe(206)
    await display.reload()
    await expect
      .poll(() => plays(display), { timeout: 20_000 })
      .toBeGreaterThan(0.2)
  })
  await page.close()
  await display.close()
})

test('a background that can’t come says so, never plays damaged, and is tried again', async () => {
  const page = await context.newPage()
  await page.goto('/settings/themes')
  const teal = card(page, 'soft-teal')
  const status = teal.getByTestId('moving-background-status')
  const download = teal.getByTestId('moving-background-download')

  for (const answer of ['gone', 'damaged'] as const) {
    await test.step(`the hub's answer: ${answer}`, async () => {
      hub = answer
      await download.click()
      await expect(
        page.getByText(/moving background couldn’t be downloaded/).last(),
      ).toBeVisible()
      await expect(status).toHaveText('Download failed')
      const video = await api.get(`${URL_PATH}/soft-teal.mp4`)
      expect(video.status()).toBe(503)
    })
  }

  hub = 'whole'
  await expect(download).toHaveText('Try again')
  await download.click()
  await expect(status).toHaveText('On the church computer')
  await expect(download).toBeHidden()
  await page.close()
})

test('every video on the hub is the one its theme expects', async () => {
  hub = 'whole'
  const names = templates
    .filter((template) => template.season)
    .map(
      (template) =>
        template.layouts.song?.background.videoUrl?.match(
          /([a-z-]+)\.mp4$/,
        )?.[1] as string,
    )
  const answers = await Promise.all(
    names.map((name) =>
      api.post(`${URL_PATH}/${name}/download`, { timeout: 60_000 }),
    ),
  )
  for (const [index, answer] of answers.entries()) {
    expect(answer.status(), names[index]).toBe(200)
    expect((await answer.json()).data.status).toBe('ready')
  }
  expect((await api.post(`${URL_PATH}/no-such/download`)).status()).toBe(404)
})
