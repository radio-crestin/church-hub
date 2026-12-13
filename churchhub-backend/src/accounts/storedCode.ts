import { hashToken } from '../sync/hashToken'
import type { SyncStore } from '../sync/state/ChurchState'

/** How the sign-in codes and their tries are kept: sealed, under this prefix, with their expiry. */
export const CODE_INFO = 'church-hub-auth-codes-v1'
export const CODES_PREFIX = 'auth-codes/'

export interface StoredCode {
  value: string
  expiresAt: number
}

/** Where an entry is kept in the private store: `auth-codes/<hmac(key)>`. */
export const codeObjectKey = async (store: SyncStore, key: string): Promise<string> =>
  `${CODES_PREFIX}${await hashToken(`auth-code:${key}`, store.secret)}`
