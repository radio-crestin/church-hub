import { expect, type Page, test } from '@playwright/test'

import { lanBaseUrl } from './helpers/lan-address'
import { whoseCode } from './helpers/whose-code'

/**
 * Pairing a phone with the computer (CH-050). Settings > Phones on the
 * computer shows a QR code for the account the phone signs in with; a phone
 * on the church Wi-Fi opens it with its camera and is signed in, and the
 * Church Hub app on the phone reads it with "Scan the QR code" and connects
 * at once. The `page` fixture (localhost) plays the computer.
 */

const PHONE = { width: 390, height: 844 }
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'

async function createUser(page: Page, name: string) {
  const created = await page.request.post('/api/users', {
    data: { name, permissions: ['songs.view', 'control_room.view'] },
  })
  expect(created.ok()).toBe(true)
  const { data } = await created.json()
  return { id: data.user.id as number, token: data.token as string }
}

/** The link in the pairing QR code on the computer's Settings > Phones. */
async function pairingLink(page: Page) {
  const qr = page.getByTestId('pairing-qr')
  await expect(qr).toBeVisible()
  return (await qr.getAttribute('data-url')) as string
}

/** The account `page`'s browser is signed in as on the computer. */
const signedInAs = (page: Page) =>
  page.evaluate(async () => {
    const res = await fetch('/api/auth/me', { credentials: 'include' })
    return ((await res.json()) as { data: { name: string } | null }).data?.name
  })

test('Pairing a phone: the code on Settings › Phones signs it in after one tap, never silently from another site, and the phone app scans it and connects', async ({
  page,
  browser,
  baseURL,
}) => {
  const name = `Phone user ${Date.now()}`
  const user = await createUser(page, name)
  const link = `${baseURL}/api/auth/user/${encodeURIComponent(user.token)}`
  try {
    await test.step('Settings › Phones shows the code for the account picked', async () => {
      await page.goto('/settings/phones')
      await page.getByTestId('phone-account').click()
      await page
        .getByTestId('phone-account-option')
        .filter({ hasText: name })
        .click()
      const code = await pairingLink(page)
      expect(await whoseCode(page.request, code)).toBe(name)
      // The sign-in stays in the part of the address no browser sends.
      expect(new URL(code).pathname).toMatch(/^\/(pair|open-link)$/)
      expect(new URL(code).search).toBe('')
    })

    await test.step('a code from before the network was encrypted still signs a phone in, with one tap', async () => {
      const phone = await browser.newContext({
        storageState: { cookies: [], origins: [] },
        viewport: PHONE,
      })
      const phonePage = await phone.newPage()
      await phonePage.goto(`${lanBaseUrl()}${new URL(link).pathname}`)
      // Over plain http on the network a browser can't say who opened the
      // link, so the phone confirms with one tap.
      await expect(
        phonePage.getByText(`Sign in on this device as ${name}?`),
      ).toBeVisible()
      await phonePage.getByRole('button', { name: /Sign in/ }).click()
      await expect.poll(() => signedInAs(phonePage)).toBe(name)
      await phone.close()
    })

    await test.step('a link opened from another site asks before it signs in', async () => {
      const visitor = await browser.newContext({
        storageState: { cookies: [], origins: [] },
      })
      const other = await visitor.newPage()
      await other.route('http://other-site.test/', (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: `<a href="${link}">Open the link</a>`,
        }),
      )
      await other.goto('http://other-site.test/')
      await other.getByRole('link', { name: 'Open the link' }).click()
      await expect(
        other.getByText(`Sign in on this device as ${name}?`),
      ).toBeVisible()
      const cookies = await visitor.cookies()
      expect(cookies.some((c) => c.name === 'user_auth')).toBe(false)
      await other.getByRole('button', { name: /Sign in/ }).click()
      await expect.poll(() => signedInAs(other)).toBe(name)
      await visitor.close()
    })

    await test.step('the phone app scans the code and connects at once', async () => {
      const phoneApp = await browser.newContext({
        storageState: { cookies: [], origins: [] },
        viewport: PHONE,
        userAgent: IPHONE_UA,
      })
      const app = await phoneApp.newPage()
      // The Church Hub app on an iPhone: Tauri's bridge, its camera scanner
      // reading the computer's code, and its HTTP client doing real requests.
      await app.addInitScript((scanned) => {
        const pending = new Map<number, string>()
        const bodies = new Map<number, Uint8Array>()
        let nextRid = 1
        Object.assign(window, {
          __TAURI_INTERNALS__: {
            metadata: {
              currentWindow: { label: 'main' },
              currentWebview: { windowLabel: 'main', label: 'main' },
            },
            transformCallback: () => 0,
            unregisterCallback: () => undefined,
            convertFileSrc: (path: string) => path,
            invoke: async (command: string, args?: Record<string, unknown>) => {
              switch (command) {
                case 'plugin:barcode-scanner|check_permissions':
                  return { camera: 'granted' }
                case 'plugin:barcode-scanner|scan':
                  return { content: scanned, format: 'QR_CODE', bounds: {} }
                case 'plugin:http|fetch': {
                  const rid = nextRid++
                  const config = args?.clientConfig as { url: string }
                  pending.set(rid, config.url)
                  return rid
                }
                case 'plugin:http|fetch_send': {
                  const url = pending.get(args?.rid as number) as string
                  const res = await fetch(url)
                  const rid = nextRid++
                  bodies.set(rid, new Uint8Array(await res.arrayBuffer()))
                  return {
                    status: res.status,
                    statusText: res.statusText,
                    url,
                    headers: [],
                    rid,
                  }
                }
                case 'plugin:http|fetch_read_body': {
                  // As the plugin's Rust side answers: one chunk per call,
                  // ending in 0, then [1] once the body is read.
                  const rid = args?.rid as number
                  const body = bodies.get(rid)
                  bodies.delete(rid)
                  return body ? Uint8Array.from([...body, 0]).buffer : [1]
                }
                default:
                  return null
              }
            },
          },
        })
      }, link)

      await app.goto('/')
      // Its first screen: connecting opens the camera on the code at once.
      await app.getByTestId('phone-start-connect').click()
      // Saved, the app reloads onto the computer: read across the reload.
      await expect
        .poll(() =>
          app
            .evaluate(() => ({
              server: localStorage.getItem('church-hub-api-url'),
              token: localStorage.getItem('church-hub-user-auth'),
            }))
            .catch(() => null),
        )
        .toEqual({ server: baseURL, token: user.token })
      await phoneApp.close()
    })
  } finally {
    await page.request.delete(`/api/users/${user.id}`)
  }
})
