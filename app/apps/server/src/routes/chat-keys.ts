import { readJson } from './chat-body'
import { authMiddleware } from '../middleware/auth'
import { requirePermission } from '../middleware/permissions'
import {
  addReturnedChatKeys,
  type ChatKeysAnswer,
  getChatKeys,
  pairingChatKeyParam,
} from '../service/chat-keys'

type Respond = (status: number, payload: unknown) => Response

const NO_KEY = { error: 'This server keeps no chat key' }
const PAIRING = /^\/api\/chat\/keys\/pairing\/(\d{1,15})$/

/** Whether the request's session still holds `chat.use`, checked afresh. */
async function stillMayChat(req: Request): Promise<boolean> {
  const { context } = await authMiddleware(req)
  return context !== null && requirePermission('chat.use')(context) === null
}

function answer(respond: Respond, keys: ChatKeysAnswer): Response {
  if (keys.kind === 'keys') return respond(200, { data: keys.bundle })
  if (keys.kind === 'none') return respond(404, NO_KEY)
  return respond(403, { error: 'Forbidden' })
}

/**
 * /api/chat/keys, for paired devices with `chat.use` (checked before, and
 * again as the ring is read, so a device removed meanwhile never gets the
 * generation its removal made): GET hands them the church's chat keys,
 * POST takes back the generations a device holds and the PC lost, then
 * hands them all. GET /api/chat/keys/pairing/:userId is the `ck` of the
 * pairing QR code for that user: null for a user who may not chat; the
 * caller is checked again as the ring is read, as for GET. Never on a
 * public link.
 */
export async function handleChatKeyRoutes(
  req: Request,
  url: URL,
  respond: Respond,
): Promise<Response | null> {
  const pairing = url.pathname.match(PAIRING)?.[1]
  if (pairing && req.method === 'GET') {
    const param = await pairingChatKeyParam(Number(pairing), () =>
      stillMayChat(req),
    )
    if ('refused' in param) return respond(403, { error: 'Forbidden' })
    return respond(200, { data: param })
  }
  if (url.pathname !== '/api/chat/keys') return null
  if (req.method === 'POST') {
    const body = await readJson(req)
    const keys = (body as { keys?: unknown } | null)?.keys
    if (!Array.isArray(keys))
      return respond(400, { error: 'keys must be a list' })
    if (!(await addReturnedChatKeys(keys))) return respond(404, NO_KEY)
  }
  return answer(respond, await getChatKeys(() => stillMayChat(req)))
}
