import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  addRoom,
  type ChatRoom,
  deleteRooms,
  markAllChatRead,
  sendMessage,
} from './helpers/chat-api'
import { lanBaseUrl } from './helpers/lan-address'
import { rawRequest } from './helpers/raw-request'
import { WORSHIP_TEAM_ACCOUNT } from '../../server/src/service/users/defaultAccounts'

/**
 * Messages: a singer of the worship team writes to the control room; the
 * operator sees it unread in the sidebar and under the Control Room's queue
 * and answers from there; the singer reads the answer, on a phone
 * too, where the Messages tab carries the unread count. Someone without `chat.use` has
 * no Messages page.
 */

const PHONE = { width: 390, height: 844 }
const createdUsers: number[] = []

async function addUser(request: APIRequestContext, permissions: string[]) {
  const name = `E2E Singer ${Date.now()}`
  const created = await request.post('/api/users', {
    data: { name, permissions },
  })
  expect(created.ok()).toBe(true)
  const { data } = await created.json()
  createdUsers.push(data.user.id)
  return { name, token: data.token as string }
}

/** A device on the church network, signed in with the user's link. */
async function signIn(
  browser: Browser,
  token: string,
  viewport?: typeof PHONE,
): Promise<Page> {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport,
  })
  const page = await context.newPage()
  await page.goto(`${lanBaseUrl()}/api/auth/user/${encodeURIComponent(token)}`)
  await page.getByRole('button', { name: /Sign in|Conectează/ }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/api/'))
  return page
}

/** Opens Messages with every room read on this device. */
async function readAll(page: Page, base = '') {
  await page.goto(`${base}/chat`)
  await expect(page.getByTestId('chat-conversation')).toBeVisible()
  await markAllChatRead(page)
  await expect(page.getByTestId('chat-conversation')).toBeVisible()
}

const createdRooms: ChatRoom[] = []

test.afterAll(async ({ request }) => {
  await deleteRooms(request, createdRooms)
  for (const id of createdUsers) await request.delete(`/api/users/${id}`)
})

test.beforeEach(async ({ page }) => {
  await setAppLanguage(page, 'en')
})

test('the worship team writes, the operator answers from the Control Room', {
  tag: '@smoke',
}, async ({ page, browser, request }) => {
  const singer = await addUser(request, [...WORSHIP_TEAM_ACCOUNT.permissions])
  await readAll(page)
  await page.goto('/present')
  await expect(page.getByTestId('control-room-chat')).toBeVisible()

  const singerPage = await signIn(browser, singer.token)
  try {
    await singerPage.goto(`${lanBaseUrl()}/chat`)
    await expect(singerPage.getByTestId('chat-conversation')).toBeVisible()
    const question = `Can we start with verse 2? <b>${Date.now()}</b>`
    await singerPage.getByTestId('chat-input').fill(question)
    await singerPage.getByTestId('chat-input').press('Enter')
    await expect(singerPage.getByTestId('chat-input')).toHaveValue('')
    await expect(
      singerPage.getByTestId('chat-message').filter({ hasText: question }),
    ).toHaveAttribute('data-mine', 'true')

    // The operator: a quiet badge in the sidebar and on the closed panel.
    await expect(page.getByTestId('sidebar-unread-chat')).toHaveText('1')
    await expect(page.getByTestId('chat-unread-pill')).toHaveText(
      '1 new message',
    )
    await page.getByTestId('control-room-chat-toggle').click()
    const received = page
      .getByTestId('chat-message')
      .filter({ hasText: question })
    // Shown as text, never as HTML.
    await expect(received).toContainText(singer.name)
    await expect(received.locator('b')).toHaveCount(0)
    await expect(page.getByTestId('sidebar-unread-chat')).toHaveCount(0)

    const reply = `Coming up ${Date.now()}`
    await page.getByTestId('chat-input').fill(reply)
    await page.getByTestId('chat-send').click()

    const answer = singerPage
      .getByTestId('chat-message')
      .filter({ hasText: reply })
    await expect(answer).toHaveAttribute('data-mine', 'false')
  } finally {
    await singerPage.context().close()
  }
})

test('on a phone, a new message puts a badge on the Messages tab', async ({
  browser,
  request,
  baseURL,
}) => {
  const singer = await addUser(request, [...WORSHIP_TEAM_ACCOUNT.permissions])
  // An operator of its own: the super admin's 5 messages in 10 seconds are
  // shared with the other tests.
  const operator = await addUser(request, ['control_room.control', 'chat.use'])
  const phone = await signIn(browser, singer.token, PHONE)
  try {
    await readAll(phone, lanBaseUrl())
    await phone.goto(`${lanBaseUrl()}/songs`)
    await expect(phone.getByTestId('mobile-tab-chat')).toBeVisible()
    await expect(phone.getByTestId('mobile-tab-chat-unread')).toHaveCount(0)

    const rooms = (await (await request.get('/api/chat/rooms')).json()).data
    for (const text of ['Start in 2 minutes', 'Verse 2 first']) {
      const sent = await rawRequest(
        baseURL as string,
        `/api/chat/rooms/${rooms[0].id}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Auth': operator.token,
          },
          body: JSON.stringify({ text: `${text} ${Date.now()}` }),
        },
      )
      expect(sent.status).toBe(201)
    }

    await expect(phone.getByTestId('mobile-tab-chat-unread')).toHaveText('2')
    // Messages has its tab: nothing waits under More.
    await expect(phone.getByTestId('mobile-tab-more-unread')).toHaveCount(0)
    await phone.getByTestId('mobile-tab-chat').click()
    await expect(phone.getByTestId('chat-conversation')).toBeVisible()
    await expect(phone.getByTestId('mobile-tab-chat-unread')).toHaveCount(0)
  } finally {
    await phone.context().close()
  }
})

test('a message sent while the room first loads shows at once', async ({
  page,
  request,
  baseURL,
}) => {
  const operator = await addUser(request, ['control_room.control', 'chat.use'])
  const room = await addRoom(request, `E2E First load ${Date.now()}`)
  createdRooms.push(room)
  await page.addInitScript((id) => {
    localStorage.setItem('church-hub:chat-room', String(id))
  }, room.id)
  let listening: () => void
  const socketListens = new Promise<void>((resolve) => {
    listening = resolve
  })
  page.on('websocket', (socket) =>
    socket.on('framereceived', () => listening()),
  )
  // The page acted on the message's ping: it asks for the rooms again.
  let sent = false
  let roomsAskedAfterPing: () => void
  const pingHandled = new Promise<void>((resolve) => {
    roomsAskedAfterPing = resolve
  })
  page.on('request', (asked) => {
    const isRooms = new URL(asked.url()).pathname === '/api/chat/rooms'
    if (sent && isRooms) roomsAskedAfterPing()
  })
  const text = `Sent during the first load ${Date.now()}`
  let firstLoad = true
  // The room's first answer is read before the message exists, and lands
  // only after the page acted on the message's ping.
  await page.route(`**/api/chat/rooms/${room.id}/messages*`, async (route) => {
    if (!firstLoad) return route.continue()
    firstLoad = false
    const before = await route.fetch()
    // On screen, listening, and still waiting for the room's messages.
    await socketListens
    await expect(page.getByTestId('chat-conversation')).toBeVisible()
    sent = true
    const reply = await sendMessage(
      baseURL as string,
      operator.token,
      room.id,
      text,
    )
    expect(reply.status).toBe(201)
    await pingHandled
    await route.fulfill({ response: before })
  })

  await page.goto('/chat')
  await expect(
    page.getByTestId('chat-message').filter({ hasText: text }),
  ).toBeVisible({ timeout: 5000 })
})

test('without chat.use there is no Messages page', async ({
  browser,
  request,
}) => {
  const reader = await addUser(request, ['songs.view'])
  const readerPage = await signIn(browser, reader.token)
  try {
    await readerPage.goto(`${lanBaseUrl()}/songs`)
    await expect(readerPage.getByTestId('sidebar-link-songs')).toBeVisible()
    await expect(readerPage.getByTestId('sidebar-link-chat')).toHaveCount(0)
    await readerPage.goto(`${lanBaseUrl()}/chat`)
    await expect(readerPage.getByTestId('chat-conversation')).toHaveCount(0)
  } finally {
    await readerPage.context().close()
  }
})
