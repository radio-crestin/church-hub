import { isAllowedAdmin } from '../admin/adminAllowlist'
import type { Bindings } from '../types'
import type { AccountSession } from './Accounts'

/** A Church Hub super admin's session: a Google sign-in of an account on the allowlist. */
export const isSuperAdminSession = (env: Bindings, session: AccountSession): boolean =>
  session.provider === 'google' && isAllowedAdmin(env, { sub: session.subject, email: session.email })
