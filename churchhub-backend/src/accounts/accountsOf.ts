import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { publicBaseUrl } from '../utils/publicBaseUrl'
import type { Accounts } from './Accounts'

/** The Accounts of the base a request came through; 503 where none runs (the Worker). */
export function accountsOf(env: Bindings, requestUrl: string): Accounts {
  if (!env.ACCOUNTS) throw new SyncError(503, 'not_configured', 'Sign-in is not configured')
  return env.ACCOUNTS(env, publicBaseUrl(env, requestUrl))
}
