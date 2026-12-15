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
  chatCall,
  deleteRooms,
} from './helpers/chat-api'
import { lanBaseUrl } from './helpers/lan-address'
import { selectOption } from './helpers/select-option'
import { WORSHIP_TEAM_ACCOUNT } from '../../server/src/service/users/defaultAccounts'

/**
 * The Messages page's rooms: a manager makes, switches, renames and deletes
 * them, clears one after a confirm, and shares one with a guest, who opens
 * the secret link, chooses a name and writes there (marked as a guest)
 * until the link is revoked. On a phone the rooms are a compact list.
 * Without chat.manage none of the controls show.
 */

const PHONE = { width: 390, height: 844 }
const createdUsers: number[] = []
const rooms: ChatRoom[] = []

test.afterAll(async ({ request }) => {
  await deleteRooms(request, rooms)
  for (const id of createdUsers) await request.delete(`/api/users/${id}`)
})

test.beforeEach(async ({ page }) => {
  await setAppLanguage(page, 'en')
})

async function ownRoom(request: APIRequestContext, name: string) {
  const room = await addRoom(request, `${name} ${Date.now()}`)
  rooms.push(room)
  return room
}

/** The room's entry in the list beside the conversation. */
const roomInList = (page: Page, name: string) =>
  page.getByTestId('chat-room').and(page.locator(`[data-room-name="${name}"]`))

/**
 * A message from someone else, each from a user of its own: one user's 5
 * messages in 10 seconds would run out across the tests.
 */
async function post(request: APIRequestContext, roomId: number, text: string) {
  const poster = await addUser(request, ['chat.use'])
  const sent = await chatCall(
    lanBaseUrl(),
    poster.token,
    'POST',
    `/api/chat/rooms/${roomId}/messages`,
    { text },
  )
  expect(sent.status).toBe(201)
}

async function roomAction(page: Page, action: string) {
  await page.getByTestId('chat-room-menu').click()
  await page.getByTestId(`chat-room-${action}`).click()
}

async function write(page: Page, text: string) {
  await page.getByTestId('chat-input').fill(text)
  await page.getByTestId('chat-input').press('Enter')
  await expect(page.getByTestId('chat-input')).toHaveValue('')
}

const message = (page: Page, text: string) =>
  page.getByTestId('chat-message').filter({ hasText: text })

/** A device on the church network, signed in with the user's link. */
async function signIn(
  browser: Browser,
  token: string,
  viewport?: typeof PHONE,
) {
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

test('a manager makes, switches, renames and deletes a room; messages stay in their room', async ({
  page,
  request,
}) => {
  const other = await ownRoom(request, 'E2E Choir')
  const name = `E2E Youth ${Date.now()}`
  await page.goto('/chat')
  await page.getByTestId('chat-room-new').click()
  await page.getByTestId('chat-room-name-input').fill(name)
  await page.getByTestId('chat-room-name-save').click()
  await expect(page.getByTestId('chat-room-name-modal')).toBeHidden()
  await expect(page.getByTestId('chat-room-title')).toHaveText(name)
  await expect(roomInList(page, name)).toHaveAttribute('aria-current', 'true')
  const made = (await (await request.get('/api/chat/rooms')).json()).data.find(
    (room: ChatRoom) => room.name === name,
  )
  rooms.push(made)

  const text = `For the youth ${Date.now()}`
  await write(page, text)
  await expect(message(page, text)).toHaveAttribute('data-mine', 'true')

  await roomInList(page, other.name).click()
  await expect(page.getByTestId('chat-room-title')).toHaveText(other.name)
  await expect(message(page, text)).toHaveCount(0)
  await roomInList(page, name).click()
  await expect(message(page, text)).toBeVisible()

  const renamed = `${name} group`
  await roomAction(page, 'rename')
  await expect(page.getByTestId('chat-room-name-input')).toHaveValue(name)
  await page.getByTestId('chat-room-name-input').fill(renamed)
  await page.getByTestId('chat-room-name-save').click()
  await expect(page.getByTestId('chat-room-title')).toHaveText(renamed)
  await expect(roomInList(page, renamed)).toBeVisible()

  await roomAction(page, 'delete')
  const confirm = page.getByTestId('chat-room-confirm')
  await expect(confirm).toContainText(`Delete “${renamed}”?`)
  await confirm.getByRole('button', { name: 'Delete room' }).click()
  await expect(roomInList(page, renamed)).toHaveCount(0)
  await expect(page.getByTestId('chat-room-title')).not.toHaveText(renamed)
})

test('clearing empties only the open room, after a confirm', async ({
  page,
  request,
}) => {
  const cleared = await ownRoom(request, 'E2E Clear')
  const kept = await ownRoom(request, 'E2E Keep')
  const goes = `Goes ${Date.now()}`
  const stays = `Stays ${Date.now()}`
  await post(request, cleared.id, goes)
  await post(request, kept.id, stays)

  await page.goto('/chat')
  await roomInList(page, cleared.name).click()
  await expect(message(page, goes)).toBeVisible()

  await roomAction(page, 'clear')
  const confirm = page.getByTestId('chat-room-confirm')
  await expect(confirm).toContainText(
    'Every message in this room is deleted for everyone.',
  )
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await expect(confirm).toBeHidden()
  await expect(message(page, goes)).toBeVisible()

  await roomAction(page, 'clear')
  await confirm.getByRole('button', { name: 'Clear messages' }).click()
  await expect(message(page, goes)).toHaveCount(0)
  await expect(page.getByText('No messages yet.')).toBeVisible()

  await roomInList(page, kept.name).click()
  await expect(message(page, stays)).toBeVisible()
})

test('another page sees a room cleared and a new room, live', async ({
  page,
  browser,
  request,
}) => {
  const room = await ownRoom(request, 'E2E Live clear')
  const text = `Before the clear ${Date.now()}`
  await post(request, room.id, text)
  const singer = await addUser(request)
  const singerPage = await signIn(browser, singer.token)
  try {
    await singerPage.goto(`${lanBaseUrl()}/chat`)
    await roomInList(singerPage, room.name).click()
    await expect(message(singerPage, text)).toBeVisible()

    await page.goto('/chat')
    await roomInList(page, room.name).click()
    await roomAction(page, 'clear')
    await page
      .getByTestId('chat-room-confirm')
      .getByRole('button', { name: 'Clear messages' })
      .click()
    await expect(message(singerPage, text)).toHaveCount(0)

    const added = await ownRoom(request, 'E2E Live new')
    await expect(roomInList(singerPage, added.name)).toBeVisible()
  } finally {
    await singerPage.context().close()
  }
})

async function addUser(
  request: APIRequestContext,
  permissions: string[] = [...WORSHIP_TEAM_ACCOUNT.permissions],
) {
  const created = await request.post('/api/users', {
    data: {
      name: `E2E Rooms ${permissions.join(' ')} ${Date.now()}`,
      permissions,
    },
  })
  expect(created.ok()).toBe(true)
  const { data } = await created.json()
  createdUsers.push(data.user.id)
  return { name: data.user.name as string, token: data.token as string }
}

test('without chat.manage, the rooms switch but nothing else shows', async ({
  browser,
  request,
}) => {
  const room = await ownRoom(request, 'E2E Singer room')
  const singer = await addUser(request)
  const desk = await signIn(browser, singer.token)
  try {
    await desk.goto(`${lanBaseUrl()}/chat`)
    await roomInList(desk, room.name).click()
    await expect(desk.getByTestId('chat-room-title')).toHaveText(room.name)
    await expect(desk.getByTestId('chat-room-new')).toHaveCount(0)
    await expect(desk.getByTestId('chat-room-menu')).toHaveCount(0)
    await write(desk, `A singer writes ${Date.now()}`)
  } finally {
    await desk.context().close()
  }
  const phone = await signIn(browser, singer.token, PHONE)
  try {
    await phone.goto(`${lanBaseUrl()}/chat`)
    await expect(phone.getByTestId('chat-room-select')).toBeVisible()
    await expect(phone.getByTestId('chat-room-new-compact')).toHaveCount(0)
    await expect(phone.getByTestId('chat-room-menu')).toHaveCount(0)
  } finally {
    await phone.context().close()
  }
})

test('on a phone, the rooms are a compact list; a room is made from beside it', async ({
  page,
  request,
}) => {
  const room = await ownRoom(request, 'E2E Phone')
  const text = `On the phone ${Date.now()}`
  await post(request, room.id, text)
  await page.setViewportSize(PHONE)
  await page.goto('/chat')
  await expect(page.getByTestId('chat-room-list')).toBeHidden()
  await selectOption(page.getByTestId('chat-room-select'), String(room.id))
  await expect(message(page, text)).toBeVisible()

  const name = `E2E Phone new ${Date.now()}`
  await page.getByTestId('chat-room-new-compact').click()
  await page.getByTestId('chat-room-name-input').fill(name)
  await page.getByTestId('chat-room-name-save').click()
  await expect(page.getByTestId('chat-room-select')).toContainText(name)
  const made = (await (await request.get('/api/chat/rooms')).json()).data.find(
    (candidate: ChatRoom) => candidate.name === name,
  )
  rooms.push(made)
})

test('a guest opens the secret link, writes as a guest, and is refused once it is revoked', async ({
  browser,
  request,
}) => {
  // A manager of its own: the super admin's 5 messages in 10 seconds are
  // shared with the other tests.
  const manager = await addUser(request, ['chat.use', 'chat.manage'])
  const page = await signIn(browser, manager.token)
  const shared = await ownRoom(request, 'E2E Guests')
  const hidden = await ownRoom(request, 'E2E Team only')
  const secret = `Team only ${Date.now()}`
  await post(request, hidden.id, secret)
  await page.goto(`${lanBaseUrl()}/chat`)
  await roomInList(page, shared.name).click()
  await roomAction(page, 'share')
  const modal = page.getByTestId('chat-link-modal')
  await expect(modal).toContainText(`Share “${shared.name}” with a guest`)
  await expect(modal.getByText('No links yet.')).toBeVisible()
  await modal.getByTestId('chat-link-create').click()
  // Remote access is off: the link opens on the church network.
  await expect(modal.getByTestId('chat-link-internet-off')).toBeVisible()
  const url = modal.getByTestId('chat-link-url')
  await expect(url).toHaveValue(/^http:\/\/[\d.]+:\d+\/chat\/guest#g=cht_/)
  const token = new URLSearchParams((await url.inputValue()).split('#')[1]).get(
    'g',
  )
  await expect(modal.getByTestId('chat-link')).toHaveCount(1)
  await modal.getByTestId('chat-link-done').click()

  // A guest on the church network, with nothing but the link.
  const guestContext = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: PHONE,
  })
  const guest = await guestContext.newPage()
  try {
    await guest.goto(`${lanBaseUrl()}/chat/guest#g=${token}`)
    await expect(guest.getByTestId('chat-guest-name-form')).toContainText(
      shared.name,
    )
    await guest.getByTestId('chat-guest-name').fill('Ana')
    await guest.getByTestId('chat-guest-join').click()
    await expect(guest.getByTestId('chat-guest-room')).toHaveText(shared.name)
    // That room only: no list of rooms, nothing from the others.
    await expect(guest.getByTestId('chat-room-list')).toHaveCount(0)
    await expect(guest.getByText(secret)).toHaveCount(0)

    const hello = `Hello from a guest ${Date.now()}`
    await write(guest, hello)
    await expect(message(guest, hello)).toHaveAttribute('data-mine', 'true')

    // The team sees it, marked as a guest's.
    const received = message(page, hello)
    await expect(received).toHaveAttribute('data-guest', 'true')
    await expect(received.getByTestId('chat-guest-badge')).toHaveText('Guest')
    await expect(received).toContainText('Ana')

    const reply = `Welcome ${Date.now()}`
    await write(page, reply)
    await expect(message(guest, reply)).toHaveAttribute('data-mine', 'false')

    await roomAction(page, 'share')
    await modal.getByTestId('chat-link-revoke').click()
    await expect(modal.getByText('No links yet.')).toBeVisible()
    await expect(guest.getByTestId('chat-guest-refused')).toBeVisible()

    await guest.reload()
    await expect(guest.getByTestId('chat-guest-refused')).toContainText(
      'This link no longer works.',
    )
  } finally {
    await guestContext.close()
    await page.context().close()
  }
})
