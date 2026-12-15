import { readAfterId, readChatName, readChatText, readJson } from './chat-body'
import {
  type ChatLink,
  type ChatMessage,
  findChatLink,
  findChatRoom,
  listChatMessages,
  takeGuestSendSlot,
  upsertChatMessage,
} from '../service/chat'
import { broadcastChatChanged } from '../websocket'

type HandleCors = (req: Request, res: Response) => Response

const GUEST_PREFIX = '/api/chat/guest/'

/** What a guest sees of a message: never the team's user ids. */
const forGuest = (message: ChatMessage): ChatMessage => ({
  ...message,
  senderId: null,
})

/**
 * Someone without an account, in the one room a secret link opens (its
 * token in `X-User-Auth`, as screen links sign in over the tunnel). The
 * token reaches these routes only: authMiddleware knows no `cht_` token, so
 * every other route refuses it. A revoked or expired link, or none, is
 * refused alike (401).
 *
 * - GET  /api/chat/guest/room                    the room and when the link ends
 * - GET  /api/chat/guest/messages?after=<id>     its messages after that one,
 *                                                 never a proposal's card
 * - POST /api/chat/guest/messages { name, text } writes as a guest
 */
export async function handleChatGuestRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
): Promise<Response | null> {
  if (!url.pathname.startsWith(GUEST_PREFIX)) return null
  const respond = (status: number, payload: unknown, headers = {}) =>
    handleCors(req, Response.json(payload, { status, headers }))
  const link = await findChatLink(req.headers.get('X-User-Auth') ?? '')
  const room = link ? findChatRoom(link.roomId) : null
  if (!link || !room) return respond(401, { error: 'No such chat link' })

  const route = `${req.method} ${url.pathname.slice(GUEST_PREFIX.length)}`
  if (route === 'GET room') {
    return respond(200, {
      data: {
        room: { id: room.id, name: room.name },
        expiresAt: link.expiresAt,
      },
    })
  }
  if (route === 'GET messages') {
    const after = readAfterId(url)
    if (after === null)
      return respond(400, { error: 'after must be a message id' })
    const page = listChatMessages(room.id, after, 'guest')
    return respond(200, { ...page, data: page.data.map(forGuest) })
  }
  if (route === 'POST messages') return postAsGuest(req, link, respond)
  return respond(404, { error: 'Not found' })
}

async function postAsGuest(
  req: Request,
  link: ChatLink,
  respond: (
    status: number,
    payload: unknown,
    headers?: HeadersInit,
  ) => Response,
): Promise<Response> {
  const body = await readJson(req)
  const name = readChatName(body)
  if ('error' in name) return respond(400, name)
  const text = readChatText(body)
  if ('error' in text) return respond(400, text)
  const retryAfter = takeGuestSendSlot(link.id)
  if (retryAfter > 0) {
    return respond(
      429,
      { error: 'Too many messages, wait a moment' },
      { 'Retry-After': String(retryAfter) },
    )
  }
  const message = upsertChatMessage({
    roomId: link.roomId,
    senderId: null,
    senderName: name.value,
    guest: true,
    text: text.value,
  })
  broadcastChatChanged()
  return respond(201, { data: forGuest(message) })
}
