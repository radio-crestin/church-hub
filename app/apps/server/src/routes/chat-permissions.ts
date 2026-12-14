import type { RoutePermission } from '../middleware/route-permissions'

/** Reading and sending messages both need `chat.use`. */
export const CHAT_PERMISSIONS: RoutePermission[] = [
  { method: 'GET', path: '/api/chat/messages', permission: 'chat.use' },
  { method: 'POST', path: '/api/chat/messages', permission: 'chat.use' },
]
