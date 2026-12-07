import type { Bindings } from '../types'

/** Each Google callback this service registers, under its public base. */
const CALLBACKS = {
  YOUTUBE_REDIRECT_URI: '/auth/youtube/callback',
  DRIVE_REDIRECT_URI: '/auth/drive/callback',
  OWNER_REDIRECT_URI: '/sync/owner/callback',
  BACKUP_REDIRECT_URI: '/backup/callback',
  ADMIN_REDIRECT_URI: '/admin/callback',
} as const

/**
 * The bindings for a request that came through `base`: its links and its
 * Google callbacks on that same base. A callback must come back to the host
 * the sign-in started on (YouTube and Drive keep their state in a cookie of
 * that host), so a configured callback is kept only when it is on `base`.
 */
export function bindingsForBase(env: Bindings, base: string): Bindings {
  const onBase = (name: keyof typeof CALLBACKS) => {
    const configured = env[name]
    return configured?.startsWith(`${base}/`) ? configured : `${base}${CALLBACKS[name]}`
  }
  return {
    ...env,
    PUBLIC_BASE_URL: base,
    YOUTUBE_REDIRECT_URI: onBase('YOUTUBE_REDIRECT_URI'),
    DRIVE_REDIRECT_URI: onBase('DRIVE_REDIRECT_URI'),
    OWNER_REDIRECT_URI: onBase('OWNER_REDIRECT_URI'),
    BACKUP_REDIRECT_URI: onBase('BACKUP_REDIRECT_URI'),
    ADMIN_REDIRECT_URI: onBase('ADMIN_REDIRECT_URI'),
  }
}
