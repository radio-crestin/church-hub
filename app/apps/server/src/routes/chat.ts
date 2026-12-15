import {
  readAfterId,
  readChatName,
  readChatText,
  readJson,
  readMarks,
} from './chat-body'
import { CHAT_PERMISSIONS } from './chat-permissions'
import {
  type CheckPermission,
  checkRoutePermission,
} from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import {
  createChatLink,
  deleteChatLink,
  deleteChatRoom,
  deleteChatRoomMessages,
  findChatRoom,
  listChatLinks,
  listChatMessages,
  listChatProposalIds,
  listChatRooms,
  takeChatSendSlot,
  upsertChatMessage,
  upsertChatRoom,
} from '../service/chat'
import { findProposals } from '../service/proposals'
import { describeScreenLinkEndpoints } from '../service/screen-links'
import { getUserById } from '../service/users'
import { broadcastChatChanged } from '../websocket'

type HandleCors = (req: Request, res: Response) => Response
type Respond = (
  status: number,
  payload: unknown,
  headers?: HeadersInit,
) => Response

const ROOM_PATH = /^\/api\/chat\/rooms\/(\d+)(?:\/(messages|links))?$/
const LINK_PATH = /^\/api\/chat\/links\/([\w-]+)$/

/**
 * The church's chat rooms (`chat.use` to read and write, `chat.manage` for
 * the rest; guests have routes/chat-guest.ts):
 *
 * - GET    /api/chat/rooms?read=<room>:<id>,…    every room: its newest message, what is unread
 * - POST   /api/chat/rooms { name }              a new room
 * - PATCH  /api/chat/rooms/:id { name }          renames it
 * - DELETE /api/chat/rooms/:id                   deletes it, its messages and links
 * - GET    /api/chat/rooms/:id/messages?after=   its messages after that one, and
 *                                               the state of every proposal its cards show
 * - POST   /api/chat/rooms/:id/messages { text } sends one
 * - DELETE /api/chat/rooms/:id/messages          clears it for everyone
 * - GET    /api/chat/rooms/:id/links             its guest links that stand
 * - POST   /api/chat/rooms/:id/links             a new guest link (its token, once)
 * - DELETE /api/chat/links/:id                   revokes one
 *
 * Every change pings pages with `chat_changed`.
 */
export async function handleChatRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
  context: RequestContext | null,
): Promise<Response | null> {
  if (!url.pathname.startsWith('/api/chat/')) return null
  const respond: Respond = (status, payload, headers = {}) =>
    handleCors(req, Response.json(payload, { status, headers }))
  const refused = checkRoutePermission(
    req,
    url.pathname,
    CHAT_PERMISSIONS,
    checkPermission,
  )
  if (refused) return handleCors(req, refused)

  if (url.pathname === '/api/chat/rooms') {
    if (req.method === 'GET') {
      const marks = readMarks(url)
      if (!marks)
        return respond(400, { error: 'read must be room:message pairs' })
      const reader = { userId: context?.userId ?? null, marks }
      return respond(200, { data: listChatRooms(reader) })
    }
    return createRoom(await readJson(req), respond)
  }
  const linkId = url.pathname.match(LINK_PATH)?.[1]
  if (linkId) {
    if (!deleteChatLink(linkId)) return respond(404, { error: 'No such link' })
    return respond(200, { data: { revoked: true } })
  }
  const [, id, part] = url.pathname.match(ROOM_PATH) ?? []
  const room = findChatRoom(Number(id))
  if (!room) return respond(404, { error: 'No such room' })
  if (part === 'messages')
    return handleMessages(req, url, room.id, respond, context)
  if (part === 'links') return handleLinks(req, room.id, respond)
  if (req.method === 'PATCH')
    return renameRoom(room.id, await readJson(req), respond)
  return deleteRoom(room.id, respond)
}

function createRoom(body: unknown, respond: Respond): Response {
  const name = readChatName(body)
  if ('error' in name) return respond(400, name)
  const room = upsertChatRoom({ name: name.value })
  broadcastChatChanged()
  return respond(201, { data: room })
}

function renameRoom(id: number, body: unknown, respond: Respond): Response {
  const name = readChatName(body)
  if ('error' in name) return respond(400, name)
  const room = upsertChatRoom({ id, name: name.value })
  broadcastChatChanged()
  return respond(200, { data: room })
}

function deleteRoom(id: number, respond: Respond): Response {
  if (deleteChatRoom(id) === 'last') {
    return respond(409, { error: 'The last room cannot be deleted' })
  }
  broadcastChatChanged()
  return respond(200, { data: { deleted: true } })
}

async function handleMessages(
  req: Request,
  url: URL,
  roomId: number,
  respond: Respond,
  context: RequestContext | null,
): Promise<Response> {
  if (req.method === 'GET') {
    const after = readAfterId(url)
    if (after === null)
      return respond(400, { error: 'after must be a message id' })
    const proposals = findProposals(listChatProposalIds(roomId))
    return respond(200, { ...listChatMessages(roomId, after), proposals })
  }
  if (req.method === 'DELETE') {
    const cleared = deleteChatRoomMessages(roomId)
    broadcastChatChanged()
    return respond(200, { data: { cleared } })
  }
  const text = readChatText(await readJson(req))
  if ('error' in text) return respond(400, text)
  const senderId = context?.userId ?? null
  const retryAfter = takeChatSendSlot(String(senderId ?? 'app'))
  if (retryAfter > 0) {
    return respond(
      429,
      { error: 'Too many messages, wait a moment' },
      { 'Retry-After': String(retryAfter) },
    )
  }
  const message = upsertChatMessage({
    roomId,
    senderId,
    senderName: senderId === null ? '' : (getUserById(senderId)?.name ?? ''),
    guest: false,
    text: text.value,
  })
  broadcastChatChanged()
  return respond(201, { data: message })
}

/**
 * A room's guest links. A new one answers its token once, with where
 * others reach this PC: over the internet (the web app and WebRTC, while
 * remote access is on) and on the church network, as screen links do.
 */
async function handleLinks(
  req: Request,
  roomId: number,
  respond: Respond,
): Promise<Response> {
  if (req.method === 'GET') return respond(200, { data: listChatLinks(roomId) })
  const link = await createChatLink(roomId)
  return respond(201, {
    data: { ...link, endpoints: describeScreenLinkEndpoints() },
  })
}
