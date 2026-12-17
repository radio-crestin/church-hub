import { fromBase64Url } from './base64url'
import type { ChatKey } from './types'

const KEY_ID = /^[A-Za-z0-9_-]{8,64}$/

/** Whether `value` is a well-formed chat key: an id and exactly 32 bytes. */
export function isChatKey(value: unknown): value is ChatKey {
  if (typeof value !== 'object' || value === null) return false
  const { id, key } = value as Record<string, unknown>
  if (typeof id !== 'string' || !KEY_ID.test(id)) return false
  if (typeof key !== 'string') return false
  try {
    return fromBase64Url(key).length === 32
  } catch {
    return false
  }
}
