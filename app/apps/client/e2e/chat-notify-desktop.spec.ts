import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  addChatUser,
  addRoom,
  type ChatRoom,
  chatCall,
  deleteRooms,
  markAllChatRead,
} from './helpers/chat-api'
import {
  listening,
  notices,
  recordNotices,
  setHidden,
} from './helpers/chat-notify-page'
import { fakeDesktopShell, shellCalls } from './helpers/fake-desktop-shell'
import { lanBaseUrl } from './helpers/lan-address'

/**
 * The desktop app's system notifications follow its shell's permission, not
 * the notification plugin's, which on desktop always says granted: on macOS
 * the shell answers UNUserNotificationCenter's authorization and asks for it
 * on the user's tap. Allowed, a new message out of view is a notification
 * (through the plugin's Notification API, recorded here); denied, it is told
 * in the app, and the settings say where to allow them.
 */

const createdUsers: number[] = []
const rooms: ChatRoom[] = []

test.afterAll(async ({ request }) => {
  await deleteRooms(request, rooms)
  for (const id of createdUsers) await request.delete(`/api/users/${id}`)
})

/** The PC's own window, signed in as the suite's super admin, on Messages. */
async function desktopWindow(
  browser: Browser,
  answers: Record<string, string>,
): Promise<Page> {
  const context = await browser.newContext()
  await recordNotices(context)
  const page = await context.newPage()
  await fakeDesktopShell(page, { answers })
  await setAppLanguage(page, 'en')
  await listening(page, () => page.goto('/chat'))
  await listening(page, () => markAllChatRead(page))
  return page
}

async function ownRoom(request: APIRequestContext, name: string) {
  const room = await addRoom(request, `${name} ${Date.now()}`)
  rooms.push(room)
  return room
}

/** A message from someone else, out of view on the songs page. */
async function postWhileHidden(
  page: Page,
  request: APIRequestContext,
  room: ChatRoom,
  text: string,
) {
  await listening(page, () => page.goto('/songs'))
  await expect(page.getByTestId('sidebar-link-chat')).toBeVisible()
  await setHidden(page, true)
  const sender = await addChatUser(request, ['chat.use'], createdUsers)
  const sent = await chatCall(
    lanBaseUrl(),
    sender.token,
    'POST',
    `/api/chat/rooms/${room.id}/messages`,
    { text },
  )
  expect(sent.status).toBe(201)
  return sender
}

test('chat-notify-desktop: asked on the user’s tap; denied, a new message is told in the app and the settings point to the system’s', async ({
  browser,
  request,
}) => {
  const page = await desktopWindow(browser, {
    notification_permission: 'default',
    request_notification_permission: 'denied',
  })
  try {
    const room = await ownRoom(request, 'E2E Desktop Denied')
    await page.getByTestId('chat-notify-button').click()
    const modal = page.getByTestId('chat-notify-modal')
    await modal.getByTestId('chat-notify-allow').click()
    await expect(modal.getByTestId('chat-notify-system-off')).toHaveText(
      'Notifications for Church Hub are off in the system’s settings. New messages still show in the app while it’s open.',
    )
    const asked = (await shellCalls(page)).map((call) => call.command)
    expect(asked).toContain('request_notification_permission')
    await page.getByTestId('chat-notify-done').click()

    const sender = await postWhileHidden(page, request, room, 'Told in app')
    await expect(
      page.getByText(`${room.name} · ${sender.name}: Told in app`),
    ).toBeVisible()
    expect(await notices(page)).toEqual([])
  } finally {
    await page.context().close()
  }
})

test('chat-notify-desktop: allowed, a new message out of view is a system notification', async ({
  browser,
  request,
}) => {
  const page = await desktopWindow(browser, {
    notification_permission: 'granted',
  })
  try {
    const room = await ownRoom(request, 'E2E Desktop Granted')
    await page.getByTestId('chat-notify-button').click()
    const modal = page.getByTestId('chat-notify-modal')
    await expect(modal.getByTestId('chat-notify-sound')).toBeEnabled()
    await expect(modal.getByTestId('chat-notify-allow')).toHaveCount(0)
    await page.getByTestId('chat-notify-done').click()

    const sender = await postWhileHidden(page, request, room, 'Hello')
    await expect
      .poll(() => notices(page))
      .toEqual([
        expect.objectContaining({
          title: `New message in ${room.name}`,
          body: `${sender.name}: Hello`,
        }),
      ])
  } finally {
    await page.context().close()
  }
})
