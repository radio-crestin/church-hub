import { type APIRequestContext, expect, type Page } from '@playwright/test'

import { escapeRegExp } from './escape-reg-exp'
import { rawRequest } from './raw-request'

/** A chat message as the API answers it. */
export interface ChatMessage {
  id: number
  roomId: number
  senderId: number | null
  senderName: string
  guest: boolean
  text: string
  createdAt: number
  /** Set: a proposal's card. */
  proposalId: string | null
}

export interface ChatRoom {
  id: number
  name: string
}

/** A request to the test server signed in with `token` (`X-User-Auth`). */
export function chatCall(
  base: string,
  token: string,
  method: string,
  path: string,
  body?: unknown,
) {
  return rawRequest(base, path, {
    method,
    headers: {
      'X-User-Auth': token,
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

/** A room of the spec's own, made by the super admin (`request`). */
export async function addRoom(
  request: APIRequestContext,
  name: string,
): Promise<ChatRoom> {
  const made = await request.post('/api/chat/rooms', { data: { name } })
  expect(made.status()).toBe(201)
  return (await made.json()).data
}

/** Deletes the rooms a spec made; the rooms other specs write in stay. */
export async function deleteRooms(
  request: APIRequestContext,
  rooms: ChatRoom[],
) {
  for (const room of rooms) await request.delete(`/api/chat/rooms/${room.id}`)
}

/** A room's messages after `after`, as `token`'s user reads them. */
export async function listMessages(
  base: string,
  token: string,
  roomId: number,
  after?: number,
) {
  const query = after === undefined ? '' : `?after=${after}`
  const res = await chatCall(
    base,
    token,
    'GET',
    `/api/chat/rooms/${roomId}/messages${query}`,
  )
  expect(res.status).toBe(200)
  return JSON.parse(res.body) as {
    data: ChatMessage[]
    oldestId: number | null
    proposals?: { id: string; state: string }[]
  }
}

/** Sends `text` to a room as `token`'s user. */
export function sendMessage(
  base: string,
  token: string,
  roomId: number,
  text: unknown,
) {
  return chatCall(base, token, 'POST', `/api/chat/rooms/${roomId}/messages`, {
    text,
  })
}

/** A new user with just `permissions`, deleted with `created`. */
export async function addChatUser(
  request: APIRequestContext,
  permissions: string[],
  created: number[],
) {
  const name = `E2E Chat ${permissions.join(' ')} ${Date.now()}`
  const res = await request.post('/api/users', {
    data: { name, permissions },
  })
  expect(res.ok()).toBe(true)
  const { data } = await res.json()
  created.push(data.user.id)
  return { id: data.user.id as number, name, token: data.token as string }
}

/**
 * Marks every room read on this page's device, as having opened each: the
 * suite's server keeps the messages other specs sent (from the last 12
 * hours, they count as unread on a new device). The page must be signed in.
 */
export async function markAllChatRead(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const me = (await (await fetch('/api/auth/me')).json()).data as {
      id: number
    }
    const rooms = (await (await fetch('/api/chat/rooms')).json()).data as {
      id: number
      last: { id: number } | null
    }[]
    const userKey = String(me.id)
    for (const room of rooms) {
      if (room.last) {
        localStorage.setItem(
          `church-hub:chat-read:${userKey}:${room.id}`,
          String(room.last.id),
        )
      }
    }
  })
  await page.reload()
}

/**
 * A room's tab on the Messages page, by its name: the name, then maybe its
 * unread count (read out, then shown), never a longer name it starts.
 */
export function roomTab(page: Page, name: string) {
  return page
    .getByRole('tab')
    .filter({ hasText: new RegExp(`^${escapeRegExp(name)}(\\d|$)`) })
}

/** Below this width Messages has a group switcher instead of the list (lg). */
const GROUP_LIST_MIN_WIDTH = 1024

const hasSwitcher = (page: Page) =>
  (page.viewportSize()?.width ?? GROUP_LIST_MIN_WIDTH) < GROUP_LIST_MIN_WIDTH

/** The phone's group switcher on Messages. */
export function groupSwitcher(page: Page) {
  return page.getByTestId('chat-group-switcher')
}

/** A group in the phone switcher's sheet, by its name, as roomTab. */
export function groupOption(page: Page, name: string) {
  return page
    .getByTestId('chat-group-switcher-option')
    .filter({ hasText: new RegExp(`^${escapeRegExp(name)}(\\d|$)`) })
}

/** Opens a group on Messages: its tab beside the conversation, or from the phone's switcher. */
export async function openRoom(page: Page, name: string) {
  if (!hasSwitcher(page)) return roomTab(page, name).click()
  await groupSwitcher(page).click()
  await groupOption(page, name).click()
}

/** Messages has this group open: its tab is the selected one, or the phone's switcher shows it. */
export async function expectRoomOpen(page: Page, name: string) {
  if (hasSwitcher(page)) {
    await expect(groupSwitcher(page)).toHaveText(name)
    return
  }
  await expect(roomTab(page, name)).toHaveAttribute('aria-selected', 'true')
}
