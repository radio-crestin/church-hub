import type { SyncStore } from '../sync/state/ChurchState'
import { openJson } from '../sync/state/openJson'
import { CODE_INFO, CODES_PREFIX, type StoredCode } from './storedCode'

/** Deletes the sign-in codes (and their tries) past their expiry: the ones nobody came back to use. */
export async function forgetExpiredCodes(store: SyncStore): Promise<void> {
  const keys = await store.states.list(CODES_PREFIX)
  await Promise.all(
    keys.map(async (key) => {
      const found = await store.states.get(key)
      if (!found) return
      const code = await openJson<StoredCode>(found.bytes, key, store.secret, CODE_INFO)
      if (code.expiresAt <= Date.now()) await store.states.delete(key)
    })
  )
}
