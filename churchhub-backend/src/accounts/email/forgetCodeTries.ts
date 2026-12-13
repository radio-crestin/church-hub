import type { SyncStore } from '../../sync/state/ChurchState'
import { codeTriesKey } from './codeTriesKey'

/** A code better-auth has just made for `email` starts with all its tries (reserveCodeTry). */
export async function forgetCodeTries(store: SyncStore, email: string): Promise<void> {
  await store.states.delete(await codeTriesKey(store, email))
}
