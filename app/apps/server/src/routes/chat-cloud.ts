import { getChatCloudStatus } from '../service/chat-cloud'

type Respond = (status: number, payload: unknown) => Response

/**
 * GET /api/chat/cloud, for users with `chat.use` (checked before): whether
 * the church chats through its encrypted cloud log (`on`), not (`off`), or
 * has no cloud link (`unlinked`), as the PC last learnt.
 */
export function handleChatCloudRoutes(respond: Respond): Response {
  return respond(200, { data: { status: getChatCloudStatus() } })
}
