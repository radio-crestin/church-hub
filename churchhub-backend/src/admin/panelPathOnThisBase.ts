import type { Bindings } from '../types'
import { adminPublicBase } from './adminPublicBase'

/** A base's path prefix as the browser sees it (`/api`), '' for none. */
const prefixOf = (base: string) => new URL(base.trim()).pathname.replace(/\/+$/, '')

/**
 * The admin panel's path when it is served on this request's public base
 * (ADMIN_PUBLIC_BASE), so its cookie can be set from here; null otherwise.
 */
export function panelPathOnThisBase(env: Bindings): string | null {
  const panelBase = adminPublicBase(env)
  if (!panelBase || !env.PUBLIC_BASE_URL) return null
  const base = new URL(env.PUBLIC_BASE_URL.trim())
  const thisBase = `${base.origin}${prefixOf(env.PUBLIC_BASE_URL)}`
  return thisBase === panelBase ? `${prefixOf(panelBase)}/admin` : null
}
