import {
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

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
 * Typing on a phone (CH-394): from the tap on a field until the keyboard is
 * gone, only the field sits above the keyboard, with none of the phone's
 * bottom bars; then they are back. In a phone's browser, the iPhone app and
 * the Android app, which each tell of their keyboard in their own way, and
 * whether it comes slowly, changes height, or never comes. Never on a PC.
 */

const PHONE = { width: 390, height: 844 }
const KEYBOARD_PX = 340
/** The composer's own padding and the page's, under it. */
const BOTTOM_GAP_PX = 40
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'

/**
 * How the page learns that the keyboard covers `px` of the screen:
 * - browser: only the visual viewport shrinks;
 * - iPhone app: `innerHeight` shrinks with it, the page (`100dvh`) doesn't;
 * - Android app: the whole window ends above the keyboard.
 */
const KEYBOARDS: Record<string, (page: Page, px: number) => Promise<void>> = {
  "a phone's browser": (page, px) => shrink(page, px, false),
  'the iPhone app': (page, px) => shrink(page, px, true),
  'the Android app': (page, px) =>
    page.setViewportSize({ ...PHONE, height: PHONE.height - px }),
}

async function shrink(page: Page, px: number, innerToo: boolean) {
  await page.evaluate(
    ({ height, inner }) => {
      const viewport = window.visualViewport!
      const get = () => height
      Object.defineProperty(viewport, 'height', { configurable: true, get })
      if (inner) {
        Object.defineProperty(window, 'innerHeight', {
          configurable: true,
          get,
        })
      }
      viewport.dispatchEvent(new Event('resize'))
    },
    { height: PHONE.height - px, inner: innerToo },
  )
}

const rooms: ChatRoom[] = []
const users: number[] = []
let room: ChatRoom
let songId: number

test.beforeAll(async ({ request }) => {
  room = await addRoom(request, `E2E Keyboard ${Date.now()}`)
  rooms.push(room)
  for (let poster = 0; poster < 3; poster++) {
    const { token } = await addChatUser(request, ['chat.use'], users)
    for (let n = 1; n <= 4; n++) {
      const text = `Mesajul ${poster * 4 + n}`
      const sent = await sendMessage(lanBaseUrl(), token, room.id, text)
      expect(sent.status).toBe(201)
    }
  }
  const song = await request.post('/api/songs', {
    data: {
      title: `E2E Keyboard ${Date.now()}`,
      slides: [{ content: '<p>Strofa 1</p>', sortOrder: 0 }],
    },
  })
  songId = (await song.json()).data.id
})

test.beforeEach(async ({ request }) => {
  await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
})

test.afterAll(async ({ request }) => {
  await request.post('/api/presentation/clear-temporary')
  await request.delete(`/api/songs/${songId}`)
  await deleteRooms(request, rooms)
  for (const id of users) await request.delete(`/api/users/${id}`)
})

async function openPhone(browser: Browser, path: string, userAgent?: string) {
  const context = await browser.newContext({
    viewport: PHONE,
    hasTouch: true,
    isMobile: true,
    userAgent,
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'ro')
  await page.goto(path)
  await expect(page.getByTestId('mobile-tab-bar')).toBeVisible({
    timeout: 15_000,
  })
  return page
}

async function openChat(browser: Browser, userAgent?: string) {
  const page = await openPhone(browser, '/chat', userAgent)
  await openRoom(page, room.name)
  await expect(page.getByTestId('mobile-live-strip')).toBeVisible()
  await expect(page.getByTestId('chat-message').last()).toBeVisible()
  return page
}

async function expectBars(page: Page, shown: boolean) {
  for (const bar of ['mobile-live-strip', 'mobile-tab-bar']) {
    await expect(page.getByTestId(bar)).toBeVisible({ visible: shown })
  }
}

/** The message box, and nothing else, right above what is `bottom` px down. */
async function expectBoxAbove(page: Page, bottom: number) {
  await expect(async () => {
    const box = (await page.getByTestId('chat-composer').boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(bottom + 1)
    expect(box.y + box.height).toBeGreaterThan(bottom - BOTTOM_GAP_PX)
    const newest = page.getByTestId('chat-message').last()
    const message = (await newest.boundingBox())!
    expect(message.y + message.height).toBeLessThanOrEqual(box.y + 1)
    expect(message.y).toBeGreaterThan(0)
  }).toPass({ timeout: 15_000 })
}

for (const [where, setKeyboard] of Object.entries(KEYBOARDS)) {
  test(`in ${where} only the message box sits above the keyboard, and the bars are back after it`, async ({
    browser,
  }) => {
    const page = await openChat(browser)
    const input = page.getByTestId('chat-input')
    const before = await page.getByTestId('chat-composer').boundingBox()

    // Gone from the tap on, before the keyboard has moved.
    await input.tap()
    await expect(input).toBeFocused()
    await expectBars(page, false)

    await setKeyboard(page, KEYBOARD_PX)
    await expectBoxAbove(page, PHONE.height - KEYBOARD_PX)
    await page.keyboard.type('Ne vedem la 10')
    await expectBars(page, false)

    // The suggestions' row, the emoji: another height.
    await setKeyboard(page, KEYBOARD_PX + 60)
    await expectBoxAbove(page, PHONE.height - KEYBOARD_PX - 60)
    await expectBars(page, false)

    // Closed with the field still focused, as Android's Back does.
    await setKeyboard(page, 0)
    await expectBars(page, true)
    await expect
      .poll(() => page.getByTestId('chat-composer').boundingBox())
      .toEqual(before)
    await expect(input).toHaveValue('Ne vedem la 10')

    // The next tap brings it again.
    await input.tap()
    await expectBars(page, false)
    await setKeyboard(page, KEYBOARD_PX)
    await expectBoxAbove(page, PHONE.height - KEYBOARD_PX)
    await page.context().close()
  })

  test(`in ${where} the bars don't flash back before a keyboard that opens slowly`, async ({
    browser,
  }) => {
    const page = await openChat(browser)
    await page.getByTestId('chat-input').tap()
    await expectBars(page, false)
    // As long as a phone's keyboard took on its first tap.
    const cameBack = page
      .getByTestId('mobile-tab-bar')
      .waitFor({ timeout: 2000 })
    await expect(cameBack).rejects.toThrow('Timeout')
    await setKeyboard(page, KEYBOARD_PX)
    await expectBars(page, false)
    await expectBoxAbove(page, PHONE.height - KEYBOARD_PX)
    await page.context().close()
  })

  test(`in ${where} a keyboard that comes late hides the bars too`, async ({
    browser,
  }) => {
    const page = await openChat(browser)
    await page.getByTestId('chat-input').tap()
    await expectBars(page, false)
    // None came in time: as if a real keyboard were attached.
    await expectBars(page, true)
    await setKeyboard(page, KEYBOARD_PX)
    await expectBars(page, false)
    await expectBoxAbove(page, PHONE.height - KEYBOARD_PX)
    await page.context().close()
  })

  test(`in ${where} the other fields sit above the keyboard the same`, async ({
    browser,
  }) => {
    const page = await openPhone(browser, '/songs')
    for (const [path, id] of [
      ['/songs', 'songs-search'],
      ['/bible', 'bible-search'],
    ]) {
      await page.goto(path)
      const field = page.getByTestId(id)
      await field.tap()
      await setKeyboard(page, KEYBOARD_PX)
      await expect(page.getByTestId('mobile-tab-bar')).toBeHidden()
      await expect(async () => {
        const box = (await field.boundingBox())!
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.y + box.height).toBeLessThanOrEqual(
          PHONE.height - KEYBOARD_PX,
        )
      }).toPass({ timeout: 15_000 })
      await setKeyboard(page, 0)
      await expect(page.getByTestId('mobile-tab-bar')).toBeVisible()
    }
    await page.context().close()
  })
}

test('with nothing on the screens only the tab bar is back after the keyboard, and the live bar coming keeps the newest message in view', async ({
  browser,
  request,
}) => {
  const page = await openChat(browser)
  const strip = page.getByTestId('mobile-live-strip')
  const tabs = page.getByTestId('mobile-tab-bar')
  const topOf = async (bar: Locator) => (await bar.boundingBox())!.y
  const setKeyboard = Object.values(KEYBOARDS)[0]

  await page.getByTestId('chat-input').tap()
  await setKeyboard(page, KEYBOARD_PX)
  await request.post('/api/presentation/clear')
  await expect(strip).toHaveCount(0)
  await expectBoxAbove(page, PHONE.height - KEYBOARD_PX)

  await setKeyboard(page, 0)
  await expect(tabs).toBeVisible()
  await expect(strip).toHaveCount(0)
  await expectBoxAbove(page, await topOf(tabs))

  await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
  await expect(strip).toBeVisible()
  await expectBoxAbove(page, await topOf(strip))
})

test('on an iPhone the room for the keyboard is there from the tap, as tall as its keyboard was last time', async ({
  browser,
}) => {
  const page = await openChat(browser, IPHONE)
  const input = page.getByTestId('chat-input')
  const boxBottom = async () => {
    const box = (await page.getByTestId('chat-composer').boundingBox())!
    return box.y + box.height
  }

  // iOS slides the page to where the field is as it gets the focus: above the
  // page, it has nothing to slide to. The field is back in its place at once.
  const bottomAtFocus = page.evaluate(
    () =>
      new Promise<number>((resolve) =>
        window.addEventListener(
          'focusin',
          (event) =>
            resolve((event.target as Element).getBoundingClientRect().bottom),
          { once: true },
        ),
      ),
  )
  await input.tap()
  expect(await bottomAtFocus).toBeLessThan(0)
  await expect(input).toBeInViewport({ ratio: 1 })
  // The first time a guess: about half the screen.
  expect(await boxBottom()).toBeLessThan(PHONE.height * 0.6)
  await shrink(page, KEYBOARD_PX, true)
  await expectBoxAbove(page, PHONE.height - KEYBOARD_PX)
  const open = await boxBottom()

  await input.blur()
  await shrink(page, 0, true)
  await expectBars(page, true)
  await input.tap()
  expect(await boxBottom()).toBe(open)
  await page.context().close()
})

test('with a real keyboard attached the bars are back, and stay from then on', async ({
  browser,
}) => {
  const page = await openChat(browser, IPHONE)
  const input = page.getByTestId('chat-input')
  await input.tap()
  await expectBars(page, false)
  await expectBars(page, true)
  await page.keyboard.type('Bine')
  await input.blur()
  await input.tap()
  await expectBars(page, true)
  await expectBoxAbove(
    page,
    (await page.getByTestId('mobile-live-strip').boundingBox())!.y,
  )
  await page.context().close()
})

for (const [phone, userAgent] of [
  ['an iPhone', IPHONE],
  ['another phone', undefined],
]) {
  test(`on ${phone} with no keyboard up yet, Send stays under the finger and sends, then the bars are back`, async ({
    browser,
  }) => {
    const page = await openChat(browser, userAgent)
    const input = page.getByTestId('chat-input')
    const send = page.getByTestId('chat-send')
    const text = `Trimis ${Date.now()}`
    await input.tap()
    await expectBars(page, false)
    // A real keyboard types; the page still waits for the phone's own.
    await page.keyboard.type(text)
    await expect(send).toBeEnabled()
    const moved = send.evaluate(async (button) => {
      const seen = (type: string) =>
        new Promise<number>((resolve) =>
          window.addEventListener(
            type,
            () => resolve(button.getBoundingClientRect().top),
            { once: true, capture: true },
          ),
        )
      const [down, up] = await Promise.all([
        seen('pointerdown'),
        seen('mouseup'),
      ])
      return up - down
    })
    await send.tap()
    expect(await moved).toBe(0)
    await expect(
      page.getByTestId('chat-message').filter({ hasText: text }),
    ).toBeVisible()
    await expectBars(page, true)
    await page.context().close()
  })
}

test('a touch that ends in no tap brings the bars back too', async ({
  browser,
}) => {
  const page = await openChat(browser)
  const input = page.getByTestId('chat-input')
  await input.tap()
  await expectBars(page, false)
  // A finger that rests on the page takes the focus, but no click follows.
  await page.evaluate(() => {
    const touch = { bubbles: true, pointerId: 7, pointerType: 'touch' }
    document.body.dispatchEvent(new PointerEvent('pointerdown', touch))
  })
  await input.blur()
  await expectBars(page, false)
  await page.evaluate(() => {
    const touch = { bubbles: true, pointerId: 7, pointerType: 'touch' }
    document.body.dispatchEvent(new PointerEvent('pointerup', touch))
  })
  await expect(page.getByTestId('mobile-tab-bar')).toBeVisible({
    timeout: 1_500,
  })
  await page.context().close()
})

test('on a computer nothing moves while a message is typed', async ({
  page,
}) => {
  await setAppLanguage(page, 'ro')
  for (const width of [PHONE.width, 1280]) {
    await page.setViewportSize({ width, height: PHONE.height })
    await page.goto('/chat')
    await openRoom(page, room.name)
    const composer = page.getByTestId('chat-composer')
    await expect(page.getByTestId('chat-message').last()).toBeVisible()
    if (width === PHONE.width) await expectBars(page, true)
    const before = await composer.boundingBox()
    await page.getByTestId('chat-input').click()
    await page.keyboard.type('Bine')
    expect(await composer.boundingBox()).toEqual(before)
    if (width === PHONE.width) await expectBars(page, true)
  }
})
