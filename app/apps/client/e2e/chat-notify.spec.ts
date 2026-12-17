import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
  type WebSocket,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  addChatUser,
  addRoom,
  type ChatRoom,
  chatCall,
  deleteRooms,
  expectRoomOpen,
  markAllChatRead,
  roomTab,
} from './helpers/chat-api'
import { lanBaseUrl } from './helpers/lan-address'

/**
 * Unread counts and notifications of new messages: the sidebar and each
 * room count the messages from others, never one's own, until the room is
 * opened. A new message elsewhere is told of: in the app while it is in
 * view, by the system (the Notification API, mocked here) while it is
 * hidden; never for the room on screen; not at all once this device turns
 * them off.
 */

interface Notice {
  title: string
  body: string
  tag: string
  silent: boolean
}

declare global {
  interface Window {
    notices: Notice[]
    pageHidden: boolean
  }
}

const createdUsers: number[] = []
const rooms: ChatRoom[] = []

test.afterAll(async ({ request }) => {
  await deleteRooms(request, rooms)
  for (const id of createdUsers) await request.delete(`/api/users/${id}`)
})

/**
 * A member's device on the church network: a granted Notification API that
 * records what it shows, and a page that can be put out of view.
 */
async function memberPage(browser: Browser, token: string): Promise<Page> {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  await context.addInitScript(() => {
    window.notices = []
    window.pageHidden = false
    class RecordedNotification {
      static permission = 'granted'
      static requestPermission = async () => 'granted'
      onclick: (() => void) | null = null
      constructor(title: string, options: Omit<Notice, 'title'>) {
        window.notices.push({ title, ...options })
      }
      close() {}
    }
    Object.assign(window, { Notification: RecordedNotification })
    Object.defineProperty(document, 'visibilityState', {
      get: () => (window.pageHidden ? 'hidden' : 'visible'),
    })
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  await page.goto(`${lanBaseUrl()}/api/auth/user/${encodeURIComponent(token)}`)
  await page.getByRole('button', { name: /Sign in|Conectează/ }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/api/'))
  await page.goto(`${lanBaseUrl()}/chat`)
  await expect(page.getByTestId('chat-conversation')).toBeVisible()
  await listening(page, () => markAllChatRead(page))
  return page
}

/**
 * Runs `load` (a navigation) and waits until the page's socket is greeted:
 * from then on every `chat_changed` ping reaches it. The app may open its
 * socket again once its pages load, so the last one counts.
 */
async function listening(page: Page, load: () => Promise<unknown>) {
  const greetings: Promise<void>[] = []
  const onSocket = (socket: WebSocket) => {
    if (!socket.url().endsWith('/ws')) return
    greetings.push(
      new Promise((resolve) => socket.once('framereceived', () => resolve())),
    )
  }
  page.on('websocket', onSocket)
  await load()
  await page.waitForLoadState('networkidle')
  await expect.poll(() => greetings.length).toBeGreaterThan(0)
  await greetings.at(-1)
  page.off('websocket', onSocket)
}

/** Opens `path` on the church network, listening. */
const open = (page: Page, path: string) =>
  listening(page, () => page.goto(`${lanBaseUrl()}${path}`))

async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((hidden) => {
    window.pageHidden = hidden
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

const notices = (page: Page) => page.evaluate(() => window.notices)

/** Back on Messages with every room read, as a member page starts. */
async function readEverything(page: Page) {
  await open(page, '/chat')
  await listening(page, () => markAllChatRead(page))
}

/** A message from someone else, each from a user of its own (5 in 10 s each). */
async function post(request: APIRequestContext, roomId: number, text: string) {
  const sender = await addChatUser(request, ['chat.use'], createdUsers)
  const sent = await chatCall(
    lanBaseUrl(),
    sender.token,
    'POST',
    `/api/chat/rooms/${roomId}/messages`,
    { text },
  )
  expect(sent.status).toBe(201)
  return sender
}

/** A member who also sees the songs: a page away from Messages. */
const addMember = (request: APIRequestContext) =>
  addChatUser(request, ['chat.use', 'songs.view'], createdUsers)

async function ownRoom(request: APIRequestContext, name: string) {
  const room = await addRoom(request, `${name} ${Date.now()}`)
  rooms.push(room)
  return room
}

test('the badges count messages from others until a room is opened; a new one is told of in the app or by the system, never for the room on screen, and not at all once turned off', async ({
  browser,
  request,
}) => {
  // Three flows in one test, each with the usual 30 s.
  test.setTimeout(3 * 30_000)
  const member = await addMember(request)
  const page = await memberPage(browser, member.token)
  try {
    await test.step('the badges count messages from others, never one’s own, until the room is opened', async () => {
      const room = await ownRoom(request, 'E2E Unread')
      await open(page, '/songs')
      const badge = page.getByTestId('sidebar-unread-chat')
      await expect(badge).toHaveCount(0)

      await post(request, room.id, 'One')
      await post(request, room.id, 'Two')
      await expect(badge).toHaveText('2')

      // One's own messages are never unread.
      const own = await chatCall(
        lanBaseUrl(),
        member.token,
        'POST',
        `/api/chat/rooms/${room.id}/messages`,
        { text: 'Mine' },
      )
      expect(own.status).toBe(201)
      await open(page, '/chat')
      await expect(
        roomTab(page, room.name).getByTestId('chat-room-unread'),
      ).toHaveText('2')
      await expect(badge).toHaveText('2')

      await roomTab(page, room.name).click()
      await expect(
        page.getByTestId('chat-message').filter({ hasText: 'Mine' }),
      ).toBeVisible()
      await expect(badge).toHaveCount(0)
      await expect(
        roomTab(page, room.name).getByTestId('chat-room-unread'),
      ).toHaveCount(0)

      // Collapsed, the count stays on the Messages icon.
      await open(page, '/songs')
      await expect(badge).toHaveCount(0)
      await post(request, room.id, 'While on songs')
      await expect(badge).toHaveText('1')
      await page.getByTestId('sidebar-collapse-toggle').click()
      await expect(page.getByTestId('sidebar-unread-dot-chat')).toHaveText('1')
      await page.getByTestId('sidebar-collapse-toggle').click()
    })

    await test.step('a new message is told of in the app, or by the system while hidden; never for the room on screen', async () => {
      const room = await ownRoom(request, 'E2E Notify')
      await readEverything(page)
      // Reading that very room (loaded first): nothing to tell.
      const loaded = page.waitForResponse((response) =>
        response.url().includes(`/api/chat/rooms/${room.id}/messages`),
      )
      await roomTab(page, room.name).click()
      await loaded
      await post(request, room.id, 'Seen here')
      await expect(
        page.getByTestId('chat-message').filter({ hasText: 'Seen here' }),
      ).toBeVisible()
      expect(await notices(page)).toEqual([])
      await expect(page.getByText(`${room.name} ·`)).toHaveCount(0)

      // Another page, in view: in the app, with a way to open the room.
      await open(page, '/songs')
      await expect(page.getByTestId('sidebar-link-chat')).toBeVisible()
      const sender = await post(request, room.id, 'Come to the front')
      const toast = page.getByText(
        `${room.name} · ${sender.name}: Come to the front`,
      )
      await expect(toast).toBeVisible()
      expect(await notices(page)).toEqual([])
      await page.getByRole('button', { name: 'Open', exact: true }).click()
      await expect(page).toHaveURL(/\/chat$/)
      await expectRoomOpen(page, room.name)

      // Out of view: the system's notification.
      await open(page, '/songs')
      await expect(page.getByTestId('sidebar-link-chat')).toBeVisible()
      await setHidden(page, true)
      const late = await post(request, room.id, 'Starting now')
      await expect
        .poll(() => notices(page))
        .toEqual([
          {
            title: `New message in ${room.name}`,
            body: `${late.name}: Starting now`,
            tag: `church-hub-chat-${room.id}`,
            silent: false,
          },
        ])
      await setHidden(page, false)
    })

    await test.step('with notifications off on this device, nothing is told; the sound follows its switch', async () => {
      const room = await ownRoom(request, 'E2E Quiet')
      await readEverything(page)
      await page.getByTestId('chat-notify-button').click()
      const modal = page.getByTestId('chat-notify-modal')
      await modal.getByTestId('chat-notify-sound').click()
      await page.getByTestId('chat-notify-done').click()

      await open(page, '/songs')
      await expect(page.getByTestId('sidebar-link-chat')).toBeVisible()
      await setHidden(page, true)
      await post(request, room.id, 'Without a sound')
      await expect
        .poll(async () => (await notices(page)).map((n) => n.silent))
        .toEqual([true])
      await setHidden(page, false)

      await open(page, '/chat')
      await page.getByTestId('chat-notify-button').click()
      await modal.getByTestId('chat-notify-enabled').click()
      await page.getByTestId('chat-notify-done').click()
      await expect(page.getByTestId('chat-notify-button')).toBeVisible()

      await open(page, '/songs')
      const badge = page.getByTestId('sidebar-unread-chat')
      await expect(badge).toHaveText('1')
      await setHidden(page, true)
      await post(request, room.id, 'Nobody is told')
      // The count still moves; nothing else.
      await expect(badge).toHaveText('2')
      await setHidden(page, false)
      // Since this page opened (the silent one was on the page before).
      expect(await notices(page)).toEqual([])
      await expect(page.getByText('Nobody is told')).toHaveCount(0)
    })
  } finally {
    await page.context().close()
  }
})
