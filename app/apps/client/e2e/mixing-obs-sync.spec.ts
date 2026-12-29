import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { type FakeObsSync, startFakeObsSync } from './helpers/fake-obs-sync'
import { lanBaseUrl } from './helpers/lan-address'
import { createUser, loginToken } from './helpers/mixing-user'
import { openTraffic } from './helpers/open-traffic'

/**
 * What a person sees of the OBS camera sync (CH-296): Settings › Livestream
 * › OBS leads to Cameras beside it, where the scenes and their
 * cameras sit in a grid; "Flash on this screen" runs the whole test in the
 * app (OBS records while it flashes and beeps), the result shows each
 * camera's delay, Apply sets OBS and Undo puts it back.
 *
 * The default `page` is the super admin's (auth.setup.ts).
 */

let obs: FakeObsSync
let savedObsConfig: { host: string; port: number }

const offset = () =>
  obs.inputs.find((i) => i.inputName === 'Mixer (X32 USB)')?.syncOffsetMs

test.describe.configure({ mode: 'serial' })

test.describe('OBS camera sync page', () => {
  test.beforeAll(async ({ request }) => {
    obs = await startFakeObsSync()
    savedObsConfig = (
      await (await request.get('/api/livestream/obs/config')).json()
    ).data
    await request.put('/api/livestream/obs/scene-automation', {
      data: { enabled: false },
    })
    const connected = await request.post('/api/mixing/tools/obs_connect', {
      data: { host: '127.0.0.1', port: obs.port, password: '' },
    })
    expect(connected.ok(), await connected.text()).toBe(true)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/tools/obs_sync_cancel', { data: {} })
    await request.post('/api/livestream/obs/disconnect')
    await obs?.close()
    await request.put('/api/livestream/obs/config', {
      data: { host: savedObsConfig.host, port: savedObsConfig.port },
    })
    await request.put('/api/livestream/obs/scene-automation', {
      data: { enabled: true },
    })
  })

  test('Settings › Livestream › OBS opens Cameras, beside it', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/settings/livestream/obs')
    await page.getByTestId('obs-settings-open-camera-sync').click()
    await expect(page).toHaveURL(/\/settings\/livestream\/cameras$/)
    const place = page.getByTestId('mixing-place-cameras')
    await expect(place).toBeVisible()
    // Scenes down, cameras across; the scene on air is marked.
    const grid = place.getByTestId('obs-sync-grid')
    await expect(
      grid.getByRole('columnheader', { name: 'Stage wide' }),
    ).toBeVisible()
    await expect(
      grid.getByRole('columnheader', { name: 'Phone (NDI)' }),
    ).toBeVisible()
    await expect(place.getByTestId('obs-sync-scene-Live')).toContainText(
      'On air',
    )
    await expect(place.getByTestId('obs-sync-scene-Intro')).not.toContainText(
      'On air',
    )
    await expect(place).toContainText('Mixer (X32 USB), offset 0 ms')
  })

  test('who only mixes finds Cameras under Livestream, and nothing that isn’t theirs to open', async ({
    browser,
    request,
    baseURL,
  }) => {
    const userId = await createUser(request, ['mixing.view'])
    const context = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    })
    await context.addCookies([
      {
        name: 'user_auth',
        value: await loginToken(baseURL as string, userId),
        url: baseURL as string,
      },
    ])
    try {
      const page = await context.newPage()
      await page.goto('/settings/livestream')
      await expect(page.getByTestId('settings-overview-cameras')).toBeVisible()
      await expect(page.getByTestId('settings-overview-youtube')).toHaveCount(0)
      await expect(
        page.getByTestId('livestream-settings-open-page'),
      ).toHaveCount(0)
      await page.getByTestId('settings-overview-cameras').click()
      await expect(page.getByTestId('mixing-place-cameras')).toBeVisible()
    } finally {
      await context.close()
      await request.delete(`/api/users/${userId}`)
    }
  })

  test('the flash screen runs the test, Apply sets OBS and Undo puts it back', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await setAppLanguage(page, 'en')
    await page.goto('/settings/livestream/cameras')
    const place = page.getByTestId('mixing-place-cameras')
    const matched = place.getByTestId('obs-sound-sync')
    const before = await matched.innerText()
    await place.getByTestId('obs-sync-measure-all').click()

    const run = place.getByTestId('obs-sync-run')
    await expect(run).toHaveAttribute('data-status', 'waiting')
    await expect(run).toContainText('Waiting for the flash screen')
    await run.getByTestId('obs-sync-flash-here').click()

    const flash = page.getByTestId('obs-flash-screen')
    await expect(flash).toBeVisible()
    await flash.getByTestId('obs-flash-start').click()
    // It flashes white with the beeps, then closes by itself. A flash lasts
    // 100 ms, shorter than expect's polling gaps: check on every frame.
    await page.waitForFunction(
      () =>
        document.querySelector<HTMLElement>('[data-testid="obs-flash-screen"]')
          ?.dataset.lit === 'true',
      undefined,
      { polling: 'raf', timeout: 15_000 },
    )
    await expect(flash).toBeHidden({ timeout: 20_000 })

    const result = place.getByTestId('obs-sync-result')
    await expect(result).toBeVisible({ timeout: 30_000 })
    await expect(result.getByRole('row', { name: /Stage wide/ })).toContainText(
      /\+1[0-4]\d ms/,
    )
    await expect(place.getByTestId('obs-sync-scene-Live')).toContainText(
      /\+\d+ ms/,
    )

    await result.getByTestId('obs-sync-apply').click()
    await expect(result).toContainText('Applied to OBS')
    await expect.poll(offset).toBeGreaterThan(150)
    await expect(matched).toContainText('Sound and cameras match.')

    await place.getByTestId('obs-sync-undo').click()
    await expect.poll(offset).toBe(0)
    await expect(matched).toHaveText(before)
  })

  test('a phone opens the flash page by its link and runs the test, nothing of it unencrypted', async ({
    browser,
    request,
  }) => {
    test.setTimeout(60_000)
    const started = await request.post('/api/mixing/tools/obs_sync_start', {
      data: { cameras: ['Close-up'] },
    })
    const { path } = (await started.json()).data.page as { path: string }
    const phone = await browser.newContext({
      storageState: { cookies: [], origins: [] },
      locale: 'ro-RO',
    })
    const page = await phone.newPage()
    const crossed = openTraffic(page)
    try {
      await page.goto(`${lanBaseUrl()}${path}`)
      await expect(
        page.getByRole('heading', { name: 'Test de sincronizare a camerelor' }),
      ).toBeVisible()
      await page.locator('#start').click()
      // The computer's answer, which the page asks for once OBS is measured.
      await expect(page.locator('#results')).toContainText('Close-up', {
        timeout: 40_000,
      })
      expect(crossed).toEqual([])
    } finally {
      await phone.close()
    }
  })

  test('the page left mid-test: the test ends, and full screen with it', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/settings/livestream/cameras')
    const run = page.getByTestId('obs-sync-run')
    const flash = page.getByTestId('obs-flash-screen')
    const isFullscreen = () =>
      page.evaluate(() => document.fullscreenElement !== null)
    await page.getByTestId('obs-sync-measure-all').click()
    await run.getByTestId('obs-sync-flash-here').click()
    await flash.getByTestId('obs-flash-start').click()
    await expect.poll(isFullscreen).toBe(true)
    await expect(run).toHaveAttribute('data-status', 'recording')

    await page.evaluate(() => history.pushState({}, '', '/songs'))
    await expect(page.getByTestId('songs-search')).toBeVisible()
    await expect(flash).toHaveCount(0)
    await expect.poll(isFullscreen).toBe(false)

    await page.goBack()
    await expect(page.getByTestId('obs-sync-grid')).toBeVisible()
    await expect(flash).toHaveCount(0)
    // OBS records no more: the test can be started again.
    await expect(run).toHaveCount(0)
  })

  test('a page that was hidden meanwhile shows what is so now', async ({
    page,
    request,
  }) => {
    const tool = async (name: string, data: object = {}) => {
      const res = await request.post(`/api/mixing/tools/${name}`, { data })
      expect(res.ok(), await res.text()).toBe(true)
    }
    const hide = (hidden: boolean) =>
      page.evaluate(
        (state) => {
          Object.defineProperty(document, 'visibilityState', {
            configurable: true,
            get: () => state,
          })
          document.dispatchEvent(new Event('visibilitychange'))
        },
        hidden ? 'hidden' : 'visible',
      )
    await setAppLanguage(page, 'en')
    await page.goto('/settings/livestream/obs')
    const line = page.getByTestId('obs-sound-sync')
    const before = await line.innerText()
    await hide(true)
    await tool('obs_sync_profile_save', { name: 'Hidden' })
    await tool('obs_sync_profile_apply', { name: 'Hidden' })
    await expect(line).toHaveText(before)
    await hide(false)
    await expect(line).toContainText('Sound and cameras match.')
    await tool('obs_sync_undo')
    await expect(line).toHaveText(before)
    await tool('obs_sync_profile_delete', { name: 'Hidden' })
  })

  test('a scene’s settings are saved and shown in its row', async ({
    page,
  }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/settings/livestream/cameras')
    const place = page.getByTestId('mixing-place-cameras')
    await place
      .getByTestId('obs-sync-scene-Intro')
      .getByRole('button')
      .first()
      .click()
    const detail = place.getByTestId('obs-sync-detail')
    await expect(detail).toContainText('Nimic salvat pentru scena aceasta.')
    await detail.getByTestId('obs-sync-save-profile').click()
    await expect(detail.getByTestId('obs-sync-profile')).toContainText(
      'Decalaj audio 0 ms, 1 cameră',
    )
    await expect(place.getByTestId('obs-sync-scene-Intro')).toContainText(
      'Salvat: Intro',
    )
    await detail.getByRole('button', { name: 'Șterge' }).click()
    await expect(detail).toContainText('Nimic salvat pentru scena aceasta.')
  })
})
