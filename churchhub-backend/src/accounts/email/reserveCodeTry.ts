import { APIError } from 'better-auth'
import type { SyncStore } from '../../sync/state/ChurchState'
import { openJson } from '../../sync/state/openJson'
import { sealJson } from '../../sync/state/sealJson'
import { CODE_INFO, type StoredCode } from '../storedCode'
import { CODE_SECONDS, CODE_TRIES } from './codeRules'
import { codeTriesKey } from './codeTriesKey'

/**
 * Takes one of the tries at `email`'s code before better-auth checks it:
 * the count is written back only if nobody wrote it since it was read (its
 * ETag), so parallel guesses never share a try. A write that loses the race
 * is refused (429 busy), and so is a try past the code's 5 (403, as
 * better-auth answers it).
 */
export async function reserveCodeTry(store: SyncStore, email: string, now: number): Promise<void> {
  const key = await codeTriesKey(store, email)
  const found = await store.states.get(key)
  const kept = found ? await openJson<StoredCode>(found.bytes, key, store.secret, CODE_INFO) : null
  const tries = kept && kept.expiresAt > now ? Number(kept.value) : 0
  if (tries >= CODE_TRIES) {
    throw new APIError('FORBIDDEN', { code: 'TOO_MANY_ATTEMPTS', message: 'Too many attempts' })
  }
  const next: StoredCode = { value: String(tries + 1), expiresAt: now + CODE_SECONDS * 1000 }
  const written = await store.states.put(key, await sealJson(next, key, store.secret, CODE_INFO), {
    contentType: 'application/octet-stream',
    cacheControl: 'no-store',
    ...(found ? { ifMatch: found.etag } : { ifNoneMatch: '*' }),
  })
  if (written === null) {
    throw new APIError('TOO_MANY_REQUESTS', { code: 'busy', message: 'Try again' })
  }
}
