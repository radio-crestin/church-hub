import { readJson } from './chat-body'
import { addReturnedChatKeys, getChatKeys } from '../service/chat-keys'

type Respond = (status: number, payload: unknown) => Response

const NO_KEY = { error: 'This server keeps no chat key' }

/**
 * /api/chat/keys, for paired devices with `chat.use` (checked before): GET
 * hands them the church's chat keys, POST takes back the generations a
 * device holds and the PC lost, then hands them all. Never on a public link.
 */
export async function handleChatKeyRoutes(
  req: Request,
  respond: Respond,
): Promise<Response> {
  if (req.method === 'GET') {
    const bundle = await getChatKeys()
    return bundle ? respond(200, { data: bundle }) : respond(404, NO_KEY)
  }
  const body = await readJson(req)
  const keys = (body as { keys?: unknown } | null)?.keys
  if (!Array.isArray(keys))
    return respond(400, { error: 'keys must be a list' })
  const bundle = await addReturnedChatKeys(keys)
  return bundle ? respond(200, { data: bundle }) : respond(404, NO_KEY)
}
