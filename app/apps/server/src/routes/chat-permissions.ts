import type { RoutePermission } from '../middleware/route-permissions'

const ROOM = /^\/api\/chat\/rooms\/\d{1,15}$/
const MESSAGES = /^\/api\/chat\/rooms\/\d{1,15}\/messages$/
const LINKS = /^\/api\/chat\/rooms\/\d{1,15}\/links$/
const LINK = /^\/api\/chat\/links\/[\w-]{1,64}$/
const PAIRING_KEYS = /^\/api\/chat\/keys\/pairing\/\d{1,15}$/

/**
 * Reading and writing in the rooms, and the church's chat keys (paired
 * devices only: screen links never hold `chat.use`), need `chat.use`; clearing a room, making,
 * renaming and deleting rooms, and their guest links need `chat.manage`.
 */
export const CHAT_PERMISSIONS: RoutePermission[] = [
  { method: 'GET', path: '/api/chat/keys', permission: 'chat.use' },
  { method: 'POST', path: '/api/chat/keys', permission: 'chat.use' },
  { method: 'GET', path: '/api/chat/cloud', permission: 'chat.use' },
  { method: 'GET', path: PAIRING_KEYS, permission: 'chat.use' },
  { method: 'GET', path: '/api/chat/members', permission: 'chat.use' },
  { method: 'GET', path: '/api/chat/rooms', permission: 'chat.use' },
  { method: 'POST', path: '/api/chat/rooms', permission: 'chat.manage' },
  { method: 'PATCH', path: ROOM, permission: 'chat.manage' },
  { method: 'DELETE', path: ROOM, permission: 'chat.manage' },
  { method: 'GET', path: MESSAGES, permission: 'chat.use' },
  { method: 'POST', path: MESSAGES, permission: 'chat.use' },
  { method: 'DELETE', path: MESSAGES, permission: 'chat.manage' },
  { method: 'GET', path: LINKS, permission: 'chat.manage' },
  { method: 'POST', path: LINKS, permission: 'chat.manage' },
  { method: 'DELETE', path: LINK, permission: 'chat.manage' },
]
