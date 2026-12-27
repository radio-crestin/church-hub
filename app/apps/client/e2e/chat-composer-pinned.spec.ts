import { type Browser, expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  addChatUser,
  addRoom,
  type ChatRoom,
  deleteRooms,
  openRoom,
  sendMessage,
} from './helpers/chat-api'
import { lanBaseUrl } from './helpers/lan-address'

/**
 * The chat's message box stays at the bottom of the chat, on a phone and on
 * a computer, for the team (Messages) and for a guest (the room's link):
 * only the messages scroll, the newest one shows just above the box, and
 * the box stays above an on-screen keyboard.
 */

const VIEWPORTS = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1280, height: 720 },
}
/** The box's own padding and the page's, under it at most. */
const BOTTOM_GAP_PX = 40
/** As much as a phone's keyboard covers. */
const KEYBOARD_PX = 300
const POSTERS = 4
/** One user may send 5 messages in 10 seconds. */
const MESSAGES_EACH = 4

const createdUsers: number[] = []
const rooms: ChatRoom[] = []
let room: ChatRoom
let member: { token: string }
let guestToken: string

test.beforeAll(async ({ request }) => {
  room = await addRoom(request, `E2E Pinned box ${Date.now()}`)
  rooms.push(room)
  // Long messages, enough to scroll on any screen.
  const line = 'A long message that wraps over several lines of the chat. '
  for (let poster = 0; poster < POSTERS; poster++) {
    const { token } = await addChatUser(request, ['chat.use'], createdUsers)
    for (let n = 0; n < MESSAGES_EACH; n++) {
      const sent = await sendMessage(
        lanBaseUrl(),
        token,
        room.id,
        `#${poster * MESSAGES_EACH + n + 1} ${line.repeat(4)}`,
      )
      expect(sent.status).toBe(201)
    }
  }
  member = await addChatUser(request, ['chat.use'], createdUsers)
  const link = await request.post(`/api/chat/rooms/${room.id}/links`)
  guestToken = (await link.json()).data.token
})

test.afterAll(async ({ request }) => {
  await deleteRooms(request, rooms)
  for (const id of createdUsers) await request.delete(`/api/users/${id}`)
})

async function newPage(browser: Browser, viewport: keyof typeof VIEWPORTS) {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: VIEWPORTS[viewport],
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  return page
}

/** A team member's Messages page, on the spec's room. */
async function openMembersChat(
  browser: Browser,
  viewport: keyof typeof VIEWPORTS,
) {
  const page = await newPage(browser, viewport)
  await page.goto(
    `${lanBaseUrl()}/api/auth/user/${encodeURIComponent(member.token)}`,
  )
  await page.getByRole('button', { name: /Sign in|Conectează/ }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/api/'))
  await page.goto(`${lanBaseUrl()}/chat`)
  await openRoom(page, room.name)
  return page
}

/** A guest on the room's link, named. */
async function openGuestChat(
  browser: Browser,
  viewport: keyof typeof VIEWPORTS,
) {
  const page = await newPage(browser, viewport)
  await page.goto(`${lanBaseUrl()}/chat/guest#g=${guestToken}`)
  await page.getByTestId('chat-guest-name').fill('Ana')
  await page.getByTestId('chat-guest-join').click()
  return page
}

const box = async (page: Page, testId: string) => {
  const found = await page.getByTestId(testId).last().boundingBox()
  expect(found, testId).not.toBeNull()
  return found!
}

/**
 * Where the chat ends: above a phone's bottom bars (what is live, when
 * something is, over the tab bar), else the window's bottom. The projector
 * may show something left by an earlier spec on this worker's server.
 */
async function chatBottom(page: Page, keyboard = 0) {
  let bottom = page.viewportSize()!.height
  for (const bar of ['mobile-live-strip', 'mobile-tab-bar']) {
    const found = page.getByTestId(bar)
    if (await found.isVisible()) {
      bottom = Math.min(bottom, (await found.boundingBox())!.y)
    }
  }
  return bottom - keyboard
}

/**
 * The box sits at the chat's bottom, only the messages scroll (never the
 * page), and the newest message shows just above the box.
 */
async function expectPinned(page: Page, keyboard = 0) {
  // Until the bottom bars settle: what is live shows once its state loads.
  await expect(async () => {
    const composer = await box(page, 'chat-composer')
    const bottom = await chatBottom(page, keyboard)
    expect(composer.y + composer.height).toBeLessThanOrEqual(bottom + 1)
    expect(composer.y + composer.height).toBeGreaterThan(bottom - BOTTOM_GAP_PX)
  }).toPass({ timeout: 15_000 })
  const composer = await box(page, 'chat-composer')

  const list = page.getByTestId('chat-messages')
  const scrolls = await list.evaluate((el) => el.scrollHeight > el.clientHeight)
  expect(scrolls, 'the messages scroll').toBe(true)
  const pageScrolls = await page.evaluate(() =>
    [document.scrollingElement, document.querySelector('[data-page-scroll]')]
      .filter((el): el is Element => el !== null)
      .some((el) => el.scrollHeight > el.clientHeight + 1),
  )
  expect(pageScrolls, 'the page around the chat scrolls').toBe(false)

  const newest = await box(page, 'chat-message')
  const listBox = (await list.boundingBox())!
  expect(newest.y + newest.height).toBeLessThanOrEqual(composer.y + 1)
  expect(newest.y + newest.height).toBeGreaterThan(listBox.y)
}

/** Scrolls the messages to the oldest: the box stays where it was. */
async function expectBoxStaysWhenScrolled(page: Page) {
  const before = await box(page, 'chat-composer')
  const list = page.getByTestId('chat-messages')
  await list.hover()
  await page.mouse.wheel(0, -20_000)
  await expect(page.getByTestId('chat-message').first()).toBeInViewport()
  expect(await box(page, 'chat-composer')).toEqual(before)
  await page.mouse.wheel(0, 20_000)
  await expect(page.getByTestId('chat-message').last()).toBeInViewport()
}

/**
 * The keyboard as the app sees it (followKeyboard): a phone's browser
 * shrinks only the visual viewport, which a desktop browser can't do.
 */
async function openKeyboard(page: Page) {
  await page.evaluate((px) => {
    const root = document.documentElement
    root.style.setProperty('--keyboard-height', `${px}px`)
    root.dataset.keyboardOpen = ''
  }, KEYBOARD_PX)
}

const firstMessage = (page: Page) =>
  page.getByTestId('chat-message').filter({ hasText: '#1 A long' })

async function write(page: Page, text: string) {
  await page.getByTestId('chat-input').fill(text)
  await page.getByTestId('chat-input').press('Enter')
  await expect(page.getByTestId('chat-input')).toHaveValue('')
  await expect(page.getByTestId('chat-message').last()).toContainText(text)
}

for (const viewport of ['phone', 'desktop'] as const) {
  test(`the team's message box stays at the bottom of Messages (${viewport})`, async ({
    browser,
  }) => {
    const page = await openMembersChat(browser, viewport)
    await expect(firstMessage(page)).toBeAttached()
    await expectPinned(page)
    await expectBoxStaysWhenScrolled(page)
    await write(page, `From the team on a ${viewport} ${Date.now()}`)
    await expectPinned(page)
    if (viewport === 'phone') {
      await openKeyboard(page)
      // The tab bar steps aside: the box sits right on the keyboard.
      await expect(page.getByTestId('mobile-tab-bar')).toBeHidden()
      await expectPinned(page, KEYBOARD_PX)
    }
    await page.context().close()
  })

  test(`a guest's message box stays at the bottom of the room's link (${viewport})`, async ({
    browser,
  }) => {
    const page = await openGuestChat(browser, viewport)
    await expect(page.getByTestId('chat-guest-room')).toHaveText(room.name)
    await expect(firstMessage(page)).toBeAttached()
    await expectPinned(page)
    await expectBoxStaysWhenScrolled(page)
    await write(page, `From a guest on a ${viewport} ${Date.now()}`)
    await expectPinned(page)
    if (viewport === 'phone') {
      await openKeyboard(page)
      await expectPinned(page, KEYBOARD_PX)
    }
    await page.context().close()
  })
}
