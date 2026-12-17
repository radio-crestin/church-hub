import { fetchJsonWithStatus } from '~/utils/fetcher'
import { createLogger } from '~/utils/logger'
import { upsertCachedChatMembers } from './cachedChatMembers'
import type { CloudChatMember } from '../types'

const logger = createLogger('chat-cloud')

/**
 * Keeps who may chat as the PC lists them, for the church this device is
 * bound to: with the PC off, each message of the log then shows under its
 * sender's name here. A PC that doesn't list them (an older version)
 * leaves the list as it was.
 */
export async function keepChatMembersOfPc(churchId: string): Promise<void> {
  const { status, body } = await fetchJsonWithStatus<{
    data?: CloudChatMember[]
  }>('/api/chat/members')
  if (status !== 200 || !Array.isArray(body.data)) {
    logger.debug(`The PC listed no chat members (HTTP ${status})`)
    return
  }
  upsertCachedChatMembers(churchId, body.data)
}
