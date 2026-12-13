import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { publicBaseUrl } from '../utils/publicBaseUrl'
import type { Accounts } from './Accounts'

/** The Accounts of a base (`https://hub.example.org/api`); 503 where none runs (the Worker). */
export function accountsAt(env: Bindings, base: string): Accounts {
  if (!env.ACCOUNTS) throw new SyncError(503, 'not_configured', 'Sign-in is not configured')
  return env.ACCOUNTS(env, base)
}

/** The Accounts of the public base a request came through. */
export const accountsOf = (env: Bindings, requestUrl: string): Accounts =>
  accountsAt(env, publicBaseUrl(env, requestUrl))
