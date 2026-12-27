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
  expectRoomOpen,
  markAllChatRead,
} from './helpers/chat-api'
import {
  listening,
  notices,
  recordNotices,
  setHidden,
} from './helpers/chat-notify-page'
import {
  emitShellEvent,
  fakeDesktopShell,
  shellCalls,
} from './helpers/fake-desktop-shell'
import { lanBaseUrl } from './helpers/lan-address'

/**
 * The desktop app's system notifications follow its shell's permission, not
 * the notification plugin's, which on desktop always says granted: on macOS
 * the shell answers UNUserNotificationCenter's authorization and asks for it
 * on the user's tap. Allowed, a new message out of view is a notification
 * (on Windows and Linux through the plugin's Notification API, recorded here;
 * on macOS through the shell's own `show_notification`, whose click comes
 * back as `notification-clicked`); denied, it is told in the app, and the
 * settings say where to allow them.
 */

/**
 * The desktop app's WebView on each OS, as `getCurrentPlatform` reads it
 * (`navigator.platform` first): pinned, so the spec takes the same path on
 * whichever OS runs it.
 */
const DESKTOP_OS = {
  macos: {
    platform: 'MacIntel',
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)',
  },
  windows: {
    platform: 'Win32',
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
  },
  linux: {
    platform: 'Linux x86_64',
    userAgent:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  },
} as const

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
  os: keyof typeof DESKTOP_OS = 'windows',
): Promise<Page> {
  const context = await browser.newContext()
  await context.addInitScript(({ platform, userAgent }) => {
    Object.defineProperty(Navigator.prototype, 'platform', {
      get: () => platform,
    })
    Object.defineProperty(Navigator.prototype, 'userAgent', {
      get: () => userAgent,
    })
  }, DESKTOP_OS[os])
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

test('chat-notify-desktop: on macOS the shell shows it, and a click on it opens the room in front', async ({
  browser,
  request,
}) => {
  const page = await desktopWindow(
    browser,
    { notification_permission: 'granted' },
    'macos',
  )
  try {
    const room = await ownRoom(request, 'E2E Desktop Mac')
    const sender = await postWhileHidden(page, request, room, 'Song 245 next')
    await expect
      .poll(async () =>
        (await shellCalls(page)).filter(
          (call) => call.command === 'show_notification',
        ),
      )
      .toEqual([
        expect.objectContaining({
          args: {
            id: room.id,
            title: `New message in ${room.name}`,
            body: `${sender.name}: Song 245 next`,
            sound: 'Ping',
          },
        }),
      ])
    expect(await notices(page)).toEqual([])

    await setHidden(page, false)
    await emitShellEvent(page, 'notification-clicked', room.id)
    await expect(page).toHaveURL(/\/chat$/)
    await expectRoomOpen(page, room.name)
    const asked = (await shellCalls(page)).map((call) => call.command)
    expect(asked).toContain('plugin:window|set_focus')
  } finally {
    await page.context().close()
  }
})

test('chat-notify-desktop: on Linux a click on it opens the room, and the shell brings the minimised app back', async ({
  browser,
  request,
}) => {
  const page = await desktopWindow(
    browser,
    { notification_permission: 'granted' },
    'linux',
  )
  try {
    const room = await ownRoom(request, 'E2E Desktop Linux')
    await postWhileHidden(page, request, room, 'Song 245 next')
    await expect.poll(async () => (await notices(page)).length).toBe(1)

    await setHidden(page, false)
    await emitShellEvent(page, 'actionPerformed', {
      actionId: 'tap',
      notification: { id: room.id },
    })
    await expect(page).toHaveURL(/\/chat$/)
    await expectRoomOpen(page, room.name)
    expect(await shellCalls(page)).toContainEqual(
      expect.objectContaining({
        command: 'bring_window_forward',
        args: { label: 'main' },
      }),
    )
  } finally {
    await page.context().close()
  }
})
