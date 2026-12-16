import type { RequestContext } from '../middleware/types'
import { getChatCloudStatus, mintChatCloudPass } from '../service/chat-cloud'
import { createLogger } from '../utils/logger'

type Respond = (status: number, payload: unknown) => Response

const logger = createLogger('chat-cloud')

/**
 * /api/chat/cloud, for paired devices with `chat.use` (checked before):
 * GET says whether the church chats through its cloud log (`on`), not
 * (`off`) or has no cloud link (`unlinked`); POST, when it does, mints the
 * signed-in user's device a pass to the log, so it chats on with the PC off.
 */
export async function handleChatCloudRoutes(
  req: Request,
  respond: Respond,
  context: RequestContext | null,
): Promise<Response> {
  const status = getChatCloudStatus()
  if (req.method === 'GET') return respond(200, { data: { status } })
  const userId = context?.userId
  if (userId === undefined) {
    return respond(403, { error: 'Only a signed-in user gets a chat pass' })
  }
  if (status !== 'on')
    return respond(409, { error: 'Cloud chat is not on', status })
  try {
    return respond(201, {
      data: { status, ...(await mintChatCloudPass(userId)) },
    })
  } catch (error) {
    logger.warning(
      `No chat pass for user ${userId}: ${(error as Error).message}`,
    )
    return respond(503, { error: 'Church Hub Cloud did not answer, try again' })
  }
}
