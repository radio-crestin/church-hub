import type { SecondaryStorage } from 'better-auth'
import { hashToken } from '../sync/hashToken'
import type { SyncStore } from '../sync/state/ChurchState'
import { openJson } from '../sync/state/openJson'
import { sealJson } from '../sync/state/sealJson'

export const CODE_INFO = 'church-hub-auth-codes-v1'
/** Where the codes are kept in the private store. */
export const CODES_PREFIX = 'auth-codes/'
/** better-auth's prefix for what proves an email: the sign-in codes. */
const CODE_PREFIX = 'verification:'

export interface StoredCode {
  value: string
  expiresAt: number
}

/**
 * better-auth's secondary storage: the email sign-in codes in the bucket,
 * sealed at `auth-codes/<hmac(key)>` with their expiry, so a restart
 * doesn't lose a code someone is typing (one nobody used goes the next
 * day: forgetExpiredCodes); everything else (better-auth's session index,
 * whose truth is the cookie) in `memory`.
 */
export function createCodeStorage(store: SyncStore, memory: SecondaryStorage): SecondaryStorage {
  const objectKey = async (key: string) =>
    `${CODES_PREFIX}${await hashToken(`auth-code:${key}`, store.secret)}`

  async function read(key: string): Promise<string | null> {
    const object = await objectKey(key)
    const found = await store.states.get(object)
    if (!found) return null
    const code = await openJson<StoredCode>(found.bytes, object, store.secret, CODE_INFO)
    if (code.expiresAt > Date.now()) return code.value
    await store.states.delete(object)
    return null
  }

  async function write(key: string, value: string, ttl: number | undefined) {
    const object = await objectKey(key)
    const code: StoredCode = { value, expiresAt: Date.now() + (ttl ?? 0) * 1000 }
    await store.states.put(object, await sealJson(code, object, store.secret, CODE_INFO), {
      contentType: 'application/octet-stream',
      cacheControl: 'no-store',
    })
  }

  const isCode = (key: string) => key.startsWith(CODE_PREFIX)
  return {
    get: (key) => (isCode(key) ? read(key) : memory.get(key)),
    set: (key, value, ttl) => (isCode(key) ? write(key, value, ttl) : memory.set(key, value, ttl)),
    delete: async (key) => {
      if (isCode(key)) await store.states.delete(await objectKey(key))
      else await memory.delete(key)
    },
    getAndDelete: async (key) => {
      if (!isCode(key)) return memory.getAndDelete(key)
      const value = await read(key)
      await store.states.delete(await objectKey(key))
      return value
    },
    increment: (key, ttl) => memory.increment(key, ttl),
  }
}
