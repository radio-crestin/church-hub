import type { Context } from 'hono'
import { readHostKey } from '../signal/readHostKey'
import { constantTimeEqual } from '../utils/constantTimeEqual'
import { PUBLISH_KEY_PATTERN } from './constants'
import { sharedScreenChannel } from './sharedScreenChannel'

/**
 * Null when the request carries the key `channel` comes from (the church PC
 * that shares the screen), as `Authorization: Bearer <key>`; else the 401.
 */
export async function authorizePublisher(
  c: Context,
  channel: string
): Promise<Response | null> {
  const key = readHostKey(c)
  if (
    key &&
    PUBLISH_KEY_PATTERN.test(key) &&
    constantTimeEqual(await sharedScreenChannel(key), channel)
  ) {
    return null
  }
  c.header('WWW-Authenticate', 'Bearer')
  return c.json({ error: 'Publish key required' }, 401)
}
