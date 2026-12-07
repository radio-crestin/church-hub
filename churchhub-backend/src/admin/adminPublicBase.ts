import type { Bindings } from '../types'

/**
 * The one public base the admin panel is served on (ADMIN_PUBLIC_BASE), as
 * matchPublicBase names bases (origin and path, no trailing slash); null
 * when the panel is on the admin listener only.
 */
export function adminPublicBase(env: Pick<Bindings, 'ADMIN_PUBLIC_BASE'>): string | null {
  if (!env.ADMIN_PUBLIC_BASE) return null
  const base = new URL(env.ADMIN_PUBLIC_BASE.trim())
  return `${base.origin}${base.pathname.replace(/\/+$/, '')}`
}
