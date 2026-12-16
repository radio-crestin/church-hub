import { expect, type Page, test } from '@playwright/test'

import { addChatUser, addRoom, deleteRooms } from './helpers/chat-api'
import {
  chatKeysOfLink,
  deviceChatKeys,
  pcChatKeys,
  refusedChatKeys,
} from './helpers/chat-keys'
import { lanBaseUrl } from './helpers/lan-address'
import { openPhoneApp } from './helpers/paired-phone'

/**
 * A new phone or browser gets the church's chat key in the pairing QR code,
 * in the fragment after #, which never reaches a server (CH-239). The PC
 * makes the key the first time it's needed. The device keeps it in
 * IndexedDB, and the key comes out of the address bar. Here the PC refuses
 * /api/chat/keys to the device, so the key can only come from the code.
 * Public links (a chat guest's) never carry it.
 */

/** The link in the pairing QR code on Settings › Phones, for `name`. */
async function pairingLink(page: Page, name: string) {
  await page.goto('/settings/phones')
  await page.getByTestId('phone-account').click()
  await page
    .getByTestId('phone-account-option')
    .filter({ hasText: name })
    .click()
  const qr = page.getByTestId('pairing-qr')
  await expect(qr).toHaveAttribute('data-url', /[#&]ck=/)
  return (await qr.getAttribute('data-url')) as string
}

/** Only the code may hand the device its key: the PC's route answers 404. */
const refuseChatKeys = (device: Page) =>
  device.route('**/api/chat/keys', (route) =>
    route.fulfill({ status: 404, json: { error: 'refused by the test' } }),
  )

test('chat-key-join: a phone or browser joined by the QR code holds the church’s chat key; public links carry none', async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  test.setTimeout(90_000)
  const created: number[] = []
  const rooms: { id: number; name: string }[] = []
  try {
    const user = await addChatUser(request, ['chat.use'], created)
    const link = await pairingLink(page, user.name)
    const pc = await pcChatKeys(request)

    await test.step('the code carries the PC’s current key, in the fragment', async () => {
      const carried = chatKeysOfLink(link)
      expect(carried?.current).toBe(pc.current)
      expect(carried?.keys).toEqual(
        pc.keys.filter((key) => key.id === pc.current),
      )
      expect(link.split('#')[0]).not.toContain(pc.keys[0].key)
    })

    await test.step('a browser on the church Wi-Fi opens the code: the key reaches the page, never the server, and leaves the address', async () => {
      const phone = await browser.newContext({
        storageState: { cookies: [], origins: [] },
        viewport: { width: 390, height: 844 },
      })
      const phonePage = await phone.newPage()
      const opened: string[] = []
      phonePage.on('framenavigated', (frame) => {
        if (frame === phonePage.mainFrame()) opened.push(frame.url())
      })
      const sent: string[] = []
      phonePage.on('request', (request) => sent.push(request.url()))
      const path = link.slice(link.indexOf('/api/auth/user/'))
      await phonePage.goto(`${lanBaseUrl()}${path}`)
      // The sign-in page posts to its own address: the redirect keeps the
      // fragment, so the app's first page has the key.
      await phonePage.getByRole('button', { name: /Sign in/ }).click()
      await expect
        .poll(() =>
          opened.some(
            (url) => /\/[^/]*#(.*&)?ck=/.test(url) && !url.includes('/api/'),
          ),
        )
        .toBe(true)
      await expect.poll(() => phonePage.url()).not.toContain('ck=')
      expect(sent.every((url) => !url.includes(pc.current))).toBe(true)
      // Over plain http a browser has no WebCrypto: it keeps no key, and
      // nothing waits in its storage.
      expect(
        await phonePage.evaluate(() =>
          localStorage.getItem('church-hub-pending-chat-keys'),
        ),
      ).toBeNull()
      await phone.close()
    })

    await test.step('a browser opening a personal link on a secure address keeps the key', async () => {
      const made = await request.post('/api/access-links', {
        data: { userId: user.id, name: 'Tablet', networkOnly: true },
      })
      expect(made.status()).toBe(201)
      const access = (await made.json()).data as { url: string }
      expect(chatKeysOfLink(access.url)?.current).toBe(pc.current)
      const tablet = await browser.newContext({
        storageState: { cookies: [], origins: [] },
      })
      const tabletPage = await tablet.newPage()
      await refuseChatKeys(tabletPage)
      await tabletPage.goto(
        `${baseURL}${access.url.slice(access.url.indexOf('/api/auth/user/'))}`,
      )
      await expect
        .poll(() => deviceChatKeys(tabletPage, pc).catch(() => null))
        .toEqual({ current: pc.current, ids: pc.keys.map((key) => key.id) })
      expect(tabletPage.url()).not.toContain('ck=')
      await tablet.close()
    })

    await test.step('the phone app scans the code and keeps the key across its reload', async () => {
      // The code as the phone reads it, on the address the test server has
      const scanned = `${baseURL}${link.slice(link.indexOf('/api/auth/user/'))}`
      const { phone, app } = await openPhoneApp(browser, {})
      await refuseChatKeys(app)
      await app.evaluate((scanned) => {
        const internals = (
          window as unknown as {
            __TAURI_INTERNALS__: {
              invoke: (c: string, a?: unknown) => Promise<unknown>
            }
          }
        ).__TAURI_INTERNALS__
        const invoke = internals.invoke
        internals.invoke = async (command, args) => {
          if (command === 'plugin:barcode-scanner|check_permissions') {
            return { camera: 'granted' }
          }
          if (command === 'plugin:barcode-scanner|scan') {
            return { content: scanned, format: 'QR_CODE', bounds: {} }
          }
          return invoke(command, args)
        }
      }, scanned)
      await app.getByTestId('phone-start-connect').click()
      await expect
        .poll(() =>
          app
            .evaluate(() => localStorage.getItem('church-hub-api-url'))
            .catch(() => null),
        )
        .toBe(baseURL)
      await expect
        .poll(() => deviceChatKeys(app, pc).catch(() => null))
        .toEqual({ current: pc.current, ids: [pc.current] })
      await phone.close()
    })

    await test.step('a chat guest’s link carries no key, and the guest is refused the keys', async () => {
      const room = await addRoom(request, `E2E Chat key guests ${Date.now()}`)
      rooms.push(room)
      const made = await request.post(`/api/chat/rooms/${room.id}/links`)
      const guestLink = JSON.stringify(await made.json())
      for (const key of pc.keys) expect(guestLink).not.toContain(key.key)
      const { token } = JSON.parse(guestLink).data as { token: string }
      expect(await refusedChatKeys(baseURL as string, token)).toBe(true)
    })
  } finally {
    await deleteRooms(request, rooms)
    for (const id of created) await request.delete(`/api/users/${id}`)
  }
})
