import { chatRequest } from '~/features/chat/service/chatRequest'

/** Whether the PC chats through the church's cloud log: `on`, `off` or `unlinked`. */
export async function fetchPcChatCloudStatus(): Promise<
  'on' | 'off' | 'unlinked'
> {
  const { status } = await chatRequest<{ status: 'on' | 'off' | 'unlinked' }>(
    'GET',
    '/api/chat/cloud',
    200,
  )
  return status
}
