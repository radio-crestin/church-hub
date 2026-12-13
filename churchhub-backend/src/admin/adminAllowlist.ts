import { providerOf } from '../sync/owner/accountSubject'
import type { Bindings } from '../types'

const list = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)

/**
 * Whether a Google login (its `sub` and its Google-verified email) may use
 * the admin panel: listed in ADMIN_GOOGLE_SUBS or ADMIN_EMAILS. Nobody is,
 * when neither is set, and never an Apple or email code login, whose email
 * could match a listed one: super admins sign in with Google only.
 */
export function isAllowedAdmin(
  env: Bindings,
  account: { sub: string; email: string }
): boolean {
  if (providerOf(account.sub) !== 'google') return false
  return (
    list(env.ADMIN_GOOGLE_SUBS).includes(account.sub.toLowerCase()) ||
    list(env.ADMIN_EMAILS).includes(account.email.toLowerCase())
  )
}
