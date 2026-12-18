import { type Browser, expect, type Page, test } from '@playwright/test'

/**
 * The phone app's Connect opens the camera on the computer's QR code at
 * once, full screen, with "Type the address" at the bottom for the address
 * field instead; a refused camera leaves the field with why. The camera
 * itself can't run here: the scanner plugin is played by the page, its scan
 * waiting until cancelled, as the real one does while no code is in sight.
 */

const PHONE = { width: 390, height: 844 }
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'

/** The phone app with the camera allowed or refused; its scanner's calls are kept. */
async function openPhone(browser: Browser, camera: 'granted' | 'denied') {
  const phone = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: PHONE,
    userAgent: IPHONE_UA,
  })
  const app = await phone.newPage()
  await app.addInitScript((permission) => {
    const calls: string[] = []
    let stopScan = (_reason: Error) => {}
    Object.assign(window, {
      __scannerCalls: calls,
      __TAURI_INTERNALS__: {
        metadata: {
          currentWindow: { label: 'main' },
          currentWebview: { windowLabel: 'main', label: 'main' },
        },
        transformCallback: () => 0,
        unregisterCallback: () => undefined,
        convertFileSrc: (path: string) => path,
        invoke: async (command: string) => {
          if (!command.startsWith('plugin:barcode-scanner|')) return null
          calls.push(command.replace('plugin:barcode-scanner|', ''))
          if (command.endsWith('check_permissions'))
            return { camera: permission }
          if (command.endsWith('request_permissions'))
            return { camera: permission }
          if (command.endsWith('cancel')) stopScan(new Error('cancelled'))
          if (!command.endsWith('|scan')) return null
          return new Promise((_resolve, reject) => {
            stopScan = reject
          })
        },
      },
    })
  }, camera)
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
})
