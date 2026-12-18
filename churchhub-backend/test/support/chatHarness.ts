import { setChatLogEnabled } from '../../src/chat/setChatLogEnabled'
import { createMemoryHub } from '../../src/sharedScreens/createMemoryHub'
import { addDevice } from '../../src/sync/addDevice'
import { authenticate } from '../../src/sync/authenticate'
import { commitChanges } from '../../src/sync/commitChanges'
import { registerChurch } from '../../src/sync/registerChurch'
import { createSyncStore } from '../../src/sync/state/createSyncStore'
import { readChurch } from '../../src/sync/state/readChurch'
import type { Bindings } from '../../src/types'
import { call, live, liveEnv, send, useLiveHarness, user } from './liveHarness'

/**
 * The chat log tests' setting: the live harness's in-memory S3, with the
 * hub the Node runtime gives (SHARED_SCREENS_HUB), and a church whose
 * devices can chat, manage it, or neither.
 */
export function useChatHarness(): void {
  useLiveHarness()
  const { beforeEach } = require('bun:test') as typeof import('bun:test')
  beforeEach(() => {
    live.env = { ...liveEnv(), SHARED_SCREENS_HUB: createMemoryHub() } as Bindings
  })
}

/** A church with the chat log on (unless `enabled` is false), its PC and devices of each kind. */
export async function chatChurch({ enabled = true } = {}) {
  const store = createSyncStore(live.env)
  const { churchId, serverToken } = await registerChurch(store, 'Church PC')
  const server = await authenticate(store, await readChurch(store, churchId), `Bearer ${serverToken}`)
  await commitChanges(
    store,
    server,
    [user('member', ['chat.use']), user('manager', ['chat.use', 'chat.manage']), user('stranger', [])],
    40,
    (await readChurch(store, churchId))!
  )
  if (enabled) await setChatLogEnabled(store, churchId, true)
  const device = (userId: string) => addDevice(store, churchId, { userId, name: userId })
  const member = await device('member')
  return {
    churchId,
    pc: serverToken,
    member: member.token,
    memberId: member.deviceId,
    other: (await device('member')).token,
    manager: (await device('manager')).token,
    stranger: (await device('stranger')).token,
  }
}

let nonce = 0
/** A message id of its own, as a device makes one. */
export const messageId = () => `message-${++nonce}-${Math.random().toString(36).slice(2, 8)}`

/** base64url of `bytes` random-looking bytes: a stand-in for a sealed envelope. */
export const ciphertext = (bytes = 64) => Buffer.from(new Uint8Array(bytes).fill(7)).toString('base64url')

export const messagesOf = (churchId: string) => `/chat/churches/${churchId}/messages`

/** POSTs a message. */
export const append = (churchId: string, token: string, body: object = {}) =>
  send(messagesOf(churchId), 'POST', token, {
    messageId: messageId(),
    keyId: 'k1',
    ciphertext: ciphertext(),
    ...body,
  })

/** GETs the messages after `after` (waiting `wait` seconds for one). */
export const list = (churchId: string, token: string, query = '', init: RequestInit = {}) =>
  call(`${messagesOf(churchId)}${query}`, init, token)
