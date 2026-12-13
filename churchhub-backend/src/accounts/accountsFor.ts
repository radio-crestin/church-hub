import type { Bindings } from '../types'
import type { Accounts } from './Accounts'
import { createAccounts } from './createAccounts'

/** Rebuilt well inside the Apple client secret's six months (APPLE_CLIENT_SECRET_LIFETIME). */
const REBUILD_AFTER_MS = 30 * 24 * 60 * 60 * 1000
/** Bases are a handful (PUBLIC_BASE_URL and its aliases); outside production, the request's origin. */
const MAX_BASES = 8

const built = new Map<string, { accounts: Accounts; at: number }>()

/**
 * The Accounts of a public base, built once and kept: better-auth's memory
 * (its throwaway user rows, its session index) lives with it, while
 * sessions, OAuth state and codes outlive it (cookies, the bucket).
 */
export function accountsFor(env: Bindings, base: string): Accounts {
  const kept = built.get(base)
  if (kept && Date.now() - kept.at < REBUILD_AFTER_MS) return kept.accounts
  if (!kept && built.size >= MAX_BASES) built.delete(built.keys().next().value as string)
  const accounts = createAccounts(env, base)
  built.set(base, { accounts, at: Date.now() })
  return accounts
}
