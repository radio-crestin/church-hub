import { type Browser, expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  addRoom,
  type ChatRoom,
  deleteRooms,
  expectRoomOpen,
  markAllChatRead,
  openRoom,
} from './helpers/chat-api'
import {
  listening,
  notices,
  recordNotices,
  setBehind,
  setHidden,
} from './helpers/chat-notify-page'
import { fakeDesktopShell } from './helpers/fake-desktop-shell'

/**
 * One person signed in on the PC and on their phone (CH-392): what they send
 * from one is told of and unread on the other, whether the PC's window is in
 * front, behind another one or minimised, until the conversation is opened
 * there; never on the device that sent it, nor on a screen window.
 */

const rooms: ChatRoom[] = []

test.afterAll(async ({ request }) => {
  await deleteRooms(request, rooms)
})

/** The PC's own window, as the suite's super admin. */
async function pcWindow(browser: Browser): Promise<Page> {
  const context = await browser.newContext()
  await recordNotices(context)
  const page = await context.newPage()
  await fakeDesktopShell(page, {
    answers: { notification_permission: 'granted' },
  })
  await setAppLanguage(page, 'en')
  return page
}

/** The same person's phone. */
async function phonePage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  })
  await recordNotices(context)
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  return page
}

async function send(page: Page, text: string) {
  await page.getByTestId('chat-input').fill(text)
  // The chat takes five messages in ten seconds from one person: past them
  // the text stays in the box, to be sent again a moment later.
  await expect(async () => {
    if ((await message(page, text).count()) === 0) {
      await page.getByTestId('chat-send').click({ timeout: 1000 })
    }
    await expect(message(page, text)).toBeVisible({ timeout: 2000 })
  }).toPass({ timeout: 20_000 })
}

const message = (page: Page, text: string) =>
  page.getByTestId('chat-message').filter({ hasText: text })

const bodies = async (page: Page) =>
  (await notices(page)).map((notice) => notice.body.split(': ').at(-1))

test('chat-notify-own-devices: a message from one’s phone is told of and unread on the PC until opened there, and never on the phone', async ({
  browser,
  request,
}) => {
  test.setTimeout(3 * 30_000)
  const pc = await pcWindow(browser)
  const phone = await phonePage(browser)
  const screen = await pcWindow(browser)
  try {
    const room = await addRoom(request, `E2E Own devices ${Date.now()}`)
    rooms.push(room)
    for (const page of [pc, phone]) {
      await listening(page, () => page.goto('/chat'))
      await listening(page, () => markAllChatRead(page))
    }
    await openRoom(phone, room.name)
    await expectRoomOpen(phone, room.name)
    await listening(pc, () => pc.goto('/songs'))
    await listening(screen, () => screen.goto('/screen/1'))
    const badge = pc.getByTestId('sidebar-unread-chat')
    await expect(pc.getByTestId('sidebar-link-chat')).toBeVisible()
    await expect(badge).toHaveCount(0)

    await test.step('in front: in the app, and unread', async () => {
      await send(phone, 'In front')
      await expect(
        pc.getByText(new RegExp(`${room.name} · .*In front`)),
      ).toBeVisible()
      await expect(badge).toHaveText('1')
      expect(await notices(pc)).toEqual([])
    })

    await test.step('behind another window, then minimised: by the system', async () => {
      await setBehind(pc, true)
      await send(phone, 'Behind')
      await expect.poll(() => bodies(pc)).toEqual(['Behind'])
      await expect(badge).toHaveText('2')
      await setBehind(pc, false)
      await setHidden(pc, true)
      await send(phone, 'Minimised')
      await expect.poll(() => bodies(pc)).toEqual(['Behind', 'Minimised'])
      await expect(badge).toHaveText('3')
      await setHidden(pc, false)
    })

    await test.step('opened on the PC, it is read; open and in view, a new one is neither told of nor unread', async () => {
      await listening(pc, () => pc.goto('/chat'))
      await openRoom(pc, room.name)
      await expect(message(pc, 'Minimised')).toBeVisible()
      await expect(badge).toHaveCount(0)
      await send(phone, 'While open')
      await expect(message(pc, 'While open')).toBeVisible()
      await expect(badge).toHaveCount(0)
      expect(await bodies(pc)).toEqual([])
      await expect(pc.getByText(`${room.name} ·`)).toHaveCount(0)
    })

    await test.step('open, but behind another window: told of and unread, until the window is back in front', async () => {
      await setBehind(pc, true)
      await send(phone, 'Open behind')
      await expect.poll(() => bodies(pc)).toEqual(['Open behind'])
      await expect(badge).toHaveText('1')
      await setBehind(pc, false)
      await expect(badge).toHaveCount(0)
    })

    await test.step('the phone, off the conversation, was told of none of its own, and is told of the PC’s', async () => {
      await listening(phone, () => phone.goto('/songs'))
      const tabBadge = phone.getByTestId('mobile-tab-chat-unread')
      await expect(phone.getByTestId('mobile-tab-chat')).toBeVisible()
      await expect(tabBadge).toHaveCount(0)
      await expect(phone.getByText(`${room.name} ·`)).toHaveCount(0)
      expect(await notices(phone)).toEqual([])
      await send(pc, 'From the PC')
      await expect(
        phone.getByText(new RegExp(`${room.name} · .*From the PC`)),
      ).toBeVisible()
      await expect(tabBadge).toHaveText('1')
      await expect(badge).toHaveCount(0)
      expect(await bodies(pc)).toEqual(['Open behind'])
    })

    // The screen window heard every ping and showed nothing.
    expect(await notices(screen)).toEqual([])
    await expect(screen.getByText(room.name)).toHaveCount(0)
  } finally {
    for (const page of [pc, phone, screen]) await page.context().close()
  }
})
