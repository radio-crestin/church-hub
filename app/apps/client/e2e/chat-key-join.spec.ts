import { chatKeyFragment, parseChatKeyFragment } from '@church-hub/chat-crypto'
import { expect, type Page, test } from '@playwright/test'

import { addChatUser, addRoom, deleteRooms } from './helpers/chat-api'
import {
  chatKeysOfLink,
  deviceChatKeys,
  forgedChatKeyParam,
  heldChatKeyIds,
  pcChatKeys,
  refusedChatKeys,
} from './helpers/chat-keys'
import { fakeDesktopShell } from './helpers/fake-desktop-shell'
import { lanBaseUrl } from './helpers/lan-address'
import { openPhoneApp } from './helpers/paired-phone'

/**
 * A new phone or browser gets the church's chat key in the pairing QR code,
 * in the fragment after #, which never reaches a server (CH-239). The PC
 * makes the key the first time it's needed. The device keeps it in
 * IndexedDB, and the key comes out of the address bar. Here the PC refuses
 * /api/chat/keys to the device, so the key can only come from the code.
 * Public links (a chat guest's) never carry it, nor does a code or link
 * for a user who may not chat (CH-267). A key is kept only with proof that
 * the link bringing it signed in or joined: any other page's `ck` (a link
 * anyone could send) is dropped, and a link never chooses the current key
 * of a ring the device has. The PC's own window keeps no copy.
 */

/** Chooses `name` for the pairing QR code on Settings › Phones. */
async function chooseAccount(page: Page, name: string) {
  await page.goto('/settings/phones')
  await page.getByTestId('phone-account').click()
  await page
    .getByTestId('phone-account-option')
    .filter({ hasText: name })
    .click()
}

/** The link in the pairing QR code on Settings › Phones, for `name`. */
async function pairingLink(page: Page, name: string) {
  await chooseAccount(page, name)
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

test('chat-key-join: a key is kept only with its own link’s sign-in, and never replaces the current one', async ({
  browser,
  request,
}) => {
  test.setTimeout(90_000)
  const created: number[] = []
  try {
    const user = await addChatUser(request, ['chat.use'], created)
    const pc = await pcChatKeys(request)
    const signIn = `/api/auth/user/${encodeURIComponent(user.token)}`
    const tablet = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    })
    const app = await tablet.newPage()
    await refuseChatKeys(app)

    await test.step('a page’s key with no sign-in of its own is dropped, as is a stash with a token never accepted', async () => {
      // Signed in, but the keys route refused: the device holds none yet
      await app.goto(signIn)
      await expect(app).not.toHaveURL(/\/api\/auth\//)
      const forged = forgedChatKeyParam(pc.churchId)
      await app.evaluate(
        (ck) =>
          localStorage.setItem(
            'church-hub-pending-chat-keys',
            JSON.stringify({ ck, token: 'usr_never-accepted' }),
          ),
        forged.ck,
      )
      const asked = app.waitForResponse('**/api/chat/keys')
      // A query of its own, so the page loads again (not a fragment change)
      await app.goto(`/?forged#ck=${forged.ck}`)
      await asked
      await expect.poll(() => app.url()).not.toContain('ck=')
      // What a kept key would have needed to land in IndexedDB
      await app.waitForTimeout(1_000)
      expect(await heldChatKeyIds(app, pc.churchId)).toBeNull()
      expect(
        await app.evaluate(() =>
          localStorage.getItem('church-hub-pending-chat-keys'),
        ),
      ).toBeNull()
    })

    await test.step('the same key in a sign-in link the PC accepts is kept', async () => {
      const current = chatKeyFragment({
        ...pc,
        keys: pc.keys.filter((key) => key.id === pc.current),
      })
      await app.goto(`${signIn}#ck=${current}`)
      await expect
        .poll(() => deviceChatKeys(app, pc).catch(() => null))
        .toEqual({ current: pc.current, ids: [pc.current] })
    })

    await test.step('a signed-in link’s key the device lacks is kept as history: the current one stays', async () => {
      const forged = forgedChatKeyParam(pc.churchId)
      await app.goto(`${signIn}#ck=${forged.ck}`)
      await expect
        .poll(() => heldChatKeyIds(app, pc.churchId).catch(() => null))
        .toEqual({ current: pc.current, ids: [forged.key.id, pc.current] })
      expect(app.url()).not.toContain('ck=')
    })
    await tablet.close()
  } finally {
    for (const id of created) await request.delete(`/api/users/${id}`)
  }
})

test('chat-key-join: a code or a link for a user who may not chat carries no key', async ({
  page,
  request,
}) => {
  const created: number[] = []
  try {
    const viewer = await addChatUser(request, ['songs.view'], created)
    const member = await addChatUser(request, ['chat.use'], created)
    const pc = await pcChatKeys(request)
    const pairingCk = async (userId: number) => {
      const answer = await request.get(`/api/chat/keys/pairing/${userId}`)
      expect(answer.status()).toBe(200)
      return (await answer.json()).data.ck as string | null
    }

    await test.step('the PC decides by the paired user', async () => {
      expect(await pairingCk(viewer.id)).toBeNull()
      const forMember = parseChatKeyFragment((await pairingCk(member.id)) ?? '')
      expect(forMember?.current).toBe(pc.current)
      expect(forMember?.keys.map((key) => key.id)).toEqual([pc.current])
    })

    await test.step('the QR code for a user without chat.use has no key', async () => {
      const asked = page.waitForResponse(
        `**/api/chat/keys/pairing/${viewer.id}`,
      )
      await chooseAccount(page, viewer.name)
      await asked
      const qr = page.getByTestId('pairing-qr')
      await expect(qr).toHaveAttribute('data-url', /\/api\/auth\/user\//)
      expect(await qr.getAttribute('data-url')).not.toContain('ck=')
    })

    await test.step('nor does an access link for them', async () => {
      const made = await request.post('/api/access-links', {
        data: { userId: viewer.id, name: 'No chat', networkOnly: true },
      })
      expect(made.status()).toBe(201)
      const access = (await made.json()).data as { url: string }
      expect(chatKeysOfLink(access.url)).toBeNull()
    })

    await test.step('a member deactivated gets no key in a new code', async () => {
      const off = await request.put(`/api/users/${member.id}`, {
        data: { isActive: false },
      })
      expect(off.ok()).toBe(true)
      expect(await pairingCk(member.id)).toBeNull()
    })
  } finally {
    for (const id of created) await request.delete(`/api/users/${id}`)
  }
})

test('chat-key-join: the PC’s own window keeps no copy of the keys', async ({
  browser,
  request,
}) => {
  const pc = await pcChatKeys(request)
  // Signed in as the suite's super admin, who may chat
  const computer = await browser.newContext()
  const tab = await computer.newPage()
  await tab.goto('/')
  await expect
    .poll(() => deviceChatKeys(tab, pc).catch(() => null))
    .toEqual({ current: pc.current, ids: pc.keys.map((key) => key.id) })
  await tab.close()

  // The same origin in the desktop shell: the copy an older version kept
  // is deleted, and a link's key isn't kept either.
  const window = await computer.newPage()
  await fakeDesktopShell(window)
  const forged = forgedChatKeyParam(pc.churchId)
  await window.goto(`/#ck=${forged.ck}`)
  await expect.poll(() => window.url()).not.toContain('ck=')
  await expect
    .poll(() => heldChatKeyIds(window, pc.churchId).catch(() => 'unread'))
    .toBeNull()
  await computer.close()
})
