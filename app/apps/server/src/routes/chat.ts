import { CHAT_PERMISSIONS } from './chat-permissions'
import {
  type CheckPermission,
  checkRoutePermission,
} from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import {
  CHAT_MESSAGE_MAX_LENGTH,
  listChatMessages,
  takeChatSendSlot,
  upsertChatMessage,
} from '../service/chat'
import { getUserById } from '../service/users'
import { broadcastChatChanged } from '../websocket'

type HandleCors = (req: Request, res: Response) => Response

const AFTER_ID = /^\d{1,15}$/

/**
 * The chat between the worship team and the control room (`chat.use`):
 *
 * - GET  /api/chat/messages?after=<id>  the messages after that one, oldest first
 * - POST /api/chat/messages { text }    send one; pages then get `chat_changed`
 */
export async function handleChatRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
  context: RequestContext | null,
): Promise<Response | null> {
  if (!url.pathname.startsWith('/api/chat/')) return null
  const respond = (status: number, payload: unknown, headers = {}) =>
    handleCors(req, Response.json(payload, { status, headers }))
  const refused = checkRoutePermission(
    req,
    url.pathname,
    CHAT_PERMISSIONS,
    checkPermission,
  )
  if (refused) return handleCors(req, refused)

  if (req.method === 'GET') {
    const after = url.searchParams.get('after') ?? '0'
    if (!AFTER_ID.test(after)) {
      return respond(400, { error: 'after must be a message id' })
    }
    return respond(200, { data: listChatMessages(Number(after)) })
  }

  const body = (await req.json().catch(() => null)) as { text?: unknown } | null
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!text) return respond(400, { error: 'text is required' })
  if (text.length > CHAT_MESSAGE_MAX_LENGTH) {
    return respond(400, {
      error: `text is longer than ${CHAT_MESSAGE_MAX_LENGTH} characters`,
    })
  }
  const senderId = context?.userId ?? null
  const retryAfter = takeChatSendSlot(String(senderId ?? 'app'))
  if (retryAfter > 0) {
    return respond(
      429,
      { error: 'Too many messages, wait a moment' },
      { 'Retry-After': String(retryAfter) },
    )
  }
  const senderName =
    senderId === null ? '' : (getUserById(senderId)?.name ?? '')
  const message = upsertChatMessage({ senderId, senderName, text })
  broadcastChatChanged()
  return respond(201, { data: message })
}
