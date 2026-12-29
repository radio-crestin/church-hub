import { type Browser, expect, type Page, test } from '@playwright/test'

import { openPhoneApp, tapAppLink } from './helpers/paired-phone'

/**
 * The phone app's Connect opens the camera on the computer's QR code at
 * once, full screen, with "Type the address" at the bottom for the address
 * field instead; a refused camera leaves the field with why. The camera
 * itself can't run here: the scanner plugin is played by the page, its scan
 * waiting until cancelled, as the real one does while no code is in sight.
 * A phone already connected finds it in Settings › Server connection.
 */

const PHONE = { width: 390, height: 844 }
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'

/** The phone's scanner plugin, its camera allowed or refused; the app's calls to it are kept. */
async function playScanner(app: Page, camera: 'granted' | 'denied') {
  await app.addInitScript((permission) => {
    const calls: string[] = []
    let stopScan = (_reason: Error) => {}
    const { __TAURI_INTERNALS__: bridge } = window as unknown as {
      __TAURI_INTERNALS__: {
        invoke: (command: string, args?: unknown) => Promise<unknown>
      }
    }
    const invoke = bridge.invoke
    bridge.invoke = async (command, args) => {
      if (!command.startsWith('plugin:barcode-scanner|'))
        return invoke(command, args)
      calls.push(command.replace('plugin:barcode-scanner|', ''))
      if (command.endsWith('_permissions')) return { camera: permission }
      if (command.endsWith('cancel')) stopScan(new Error('cancelled'))
      if (!command.endsWith('|scan')) return null
      return new Promise((_resolve, reject) => {
        stopScan = reject
      })
    }
    Object.assign(window, { __scannerCalls: calls })
  }, camera)
}

/** The phone app, connected to no computer yet. */
async function openPhone(browser: Browser, camera: 'granted' | 'denied') {
  const phone = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: PHONE,
    userAgent: IPHONE_UA,
  })
  const app = await phone.newPage()
  await app.addInitScript(() => {
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        metadata: {
          currentWindow: { label: 'main' },
          currentWebview: { windowLabel: 'main', label: 'main' },
        },
        transformCallback: () => 0,
        unregisterCallback: () => undefined,
        convertFileSrc: (path: string) => path,
        invoke: async () => null,
      },
    })
  })
  await playScanner(app, camera)
  await app.goto('/')
  return { phone, app }
}

const scannerCalls = (app: Page) =>
  app.evaluate(
    () => (window as unknown as { __scannerCalls: string[] }).__scannerCalls,
  )

const cameraShowsThrough = (app: Page) =>
  app.evaluate(() => document.documentElement.classList.contains('camera-live'))

test.describe('The phone app’s Connect', () => {
  test('opens the camera at once; “Type the address” stops it for the address field, and “Scan the QR code” opens it again', async ({
    browser,
  }) => {
    const { phone, app } = await openPhone(browser, 'granted')
    await app.getByTestId('phone-start-connect').click()

    const camera = app.getByTestId('pairing-camera')
    await expect(camera).toBeVisible()
    await expect.poll(() => scannerCalls(app)).toContain('scan')
    expect(await cameraShowsThrough(app)).toBe(true)
    // The app behind is hidden, so the camera's picture shows.
    await expect(app.locator('#app')).toHaveCSS('visibility', 'hidden')
    // The start-up loading page may still be fading out, or already gone.
    await expect(app.locator('#loading-screen:visible')).toHaveCount(0)

    const typeAddress = app.getByTestId('pairing-camera-type')
    const box = await typeAddress.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(44)
    await typeAddress.click()

    await expect(camera).toHaveCount(0)
    await expect.poll(() => scannerCalls(app)).toContain('cancel')
    expect(await cameraShowsThrough(app)).toBe(false)
    await expect(app.locator('#api-url')).toBeVisible()
    await expect(app.locator('#api-url')).toBeEnabled()

    await app.getByTestId('scan-pairing-code').click()
    await expect(camera).toBeVisible()
    await phone.close()
  })

  test('a refused camera leaves the address field, saying how to allow it', async ({
    browser,
  }) => {
    const { phone, app } = await openPhone(browser, 'denied')
    await app.getByTestId('phone-start-connect').click()

    await expect(app.locator('#api-url')).toBeVisible()
    await expect(app.getByTestId('pairing-camera')).toHaveCount(0)
    await expect(
      app.getByText('Church Hub needs the camera to scan the code.', {
        exact: false,
      }),
    ).toBeVisible()
    expect(await scannerCalls(app)).not.toContain('scan')
    expect(await cameraShowsThrough(app)).toBe(false)
    await phone.close()
  })

  test('a link opened while the camera is on shows its page, and Settings comes back without the camera', async ({
    browser,
    baseURL,
    request,
  }) => {
    const created = await request.post('/api/users', {
      data: {
        name: `Camera ${Date.now()}`,
        permissions: ['settings.view', 'settings.edit', 'songs.view'],
      },
    })
    const { user, token } = (await created.json()).data
    const { phone, app } = await openPhoneApp(
      browser,
      {
        pairing: {
          token,
          computer: baseURL as string,
          pairing: { relay: 'http://127.0.0.1:9', room: 'none' },
        },
      },
      baseURL,
    )
    try {
      await playScanner(app, 'granted')
      await app.goto('/settings/connection')
      const scan = app.getByTestId('scan-pairing-code')
      const camera = app.getByTestId('pairing-camera')
      const typeAddress = app.getByTestId('pairing-camera-type')
      const title = app.getByTestId('page-title')
      const settings = await title.textContent()
      await scan.click()
      await expect(typeAddress).toBeVisible()
      await expect.poll(() => scannerCalls(app)).toContain('scan')

      await tapAppLink(app, 'https://hub.radiocrestin.ro/biserica-test/songs')
      await expect(title).toBeVisible()
      await expect(title).not.toHaveText(settings as string)
      await expect(camera).toHaveCount(0)
      expect(await cameraShowsThrough(app)).toBe(false)
      expect(await scannerCalls(app)).toContain('cancel')

      await app.goBack()
      await expect(title).toHaveText(settings as string)
      await expect(scan).toBeEnabled()
      await expect(camera).toHaveCount(0)
      expect(await cameraShowsThrough(app)).toBe(false)
      await scan.click()
      await typeAddress.click()
      await expect(camera).toHaveCount(0)
    } finally {
      await phone.close()
      await request.delete(`/api/users/${user.id}`)
    }
  })
})
