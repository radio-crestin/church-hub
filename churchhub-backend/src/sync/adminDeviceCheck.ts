import { isAllowedAdmin } from '../admin/adminAllowlist'
import type { Bindings } from '../types'

/**
 * What authenticate asks of a device a Church Hub super admin opened: is
 * its account still on the allowlist? Checked on every call.
 */
export const adminDeviceCheck =
  (env: Bindings) => (admin: { googleSub: string; email: string }) =>
    isAllowedAdmin(env, { sub: admin.googleSub, email: admin.email })
